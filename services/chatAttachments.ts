// services/chatAttachments.ts — ingestion et résolution des pièces jointes (conversations normales)

import type { ChatAttachmentRef } from '@/contexts/BotContext';
import type { ChatImagePayload } from '@/services/localAI';
import {
  AI_EXTRACTED_TEXT_MAX_CHARS,
  base64ToBytes,
  extractExternalFile,
  isImageFile,
  parseDataUrl,
} from '@/services/attachmentExtract';
import {
  loadChatAttachment,
  newAttachmentId,
  saveChatAttachment,
  type StoredChatAttachment,
} from '@/services/attachmentStorage';

export const CHAT_ATTACHMENTS_MAX = 10;

export interface RawChatFile {
  name: string;
  mimeType?: string | null;
  bytes: Uint8Array;
}

export interface IngestChatFilesResult {
  added: ChatAttachmentRef[];
  errors: string[];
}

export interface ResolvedChatAttachments {
  fileContextBlock: string;
  images: ChatImagePayload[];
  warnings: string[];
}

const MAX_IMAGE_DIM = 1600;
const RESIZE_THRESHOLD_BYTES = 700 * 1024;

async function maybeShrinkWebImage(file: RawChatFile): Promise<RawChatFile> {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.Image === 'undefined') {
    return file;
  }
  if (!isImageFile(file.name, file.mimeType) || file.bytes.byteLength <= RESIZE_THRESHOLD_BYTES) {
    return file;
  }
  try {
    const blob = new Blob([file.bytes as unknown as BlobPart], { type: file.mimeType || 'image/png' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('load'));
        el.src = url;
      });
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return file;
      const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, tw, th);
      const outMime = (file.mimeType || '').toLowerCase() === 'image/png' && file.bytes.byteLength < 1_500_000
        ? 'image/png'
        : 'image/jpeg';
      const outBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outMime, 0.85));
      if (!outBlob || outBlob.size >= file.bytes.byteLength) return file;
      const buf = await outBlob.arrayBuffer();
      return { name: file.name, mimeType: outMime, bytes: new Uint8Array(buf) };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return file;
  }
}

export async function ingestRawChatFiles(files: readonly RawChatFile[]): Promise<IngestChatFilesResult> {
  const added: ChatAttachmentRef[] = [];
  const errors: string[] = [];
  for (const raw of files) {
    const prepared = await maybeShrinkWebImage(raw);
    const extracted = extractExternalFile(prepared);
    if (!extracted.ok) {
      errors.push(extracted.error);
      continue;
    }
    const id = newAttachmentId();
    await saveChatAttachment(
      extracted.kind === 'image'
        ? {
            id,
            kind: 'image',
            name: extracted.name,
            mimeType: extracted.mimeType,
            size: extracted.size,
            dataUrl: extracted.dataUrl,
          }
        : {
            id,
            kind: 'file',
            name: extracted.name,
            mimeType: extracted.mimeType,
            size: extracted.size,
            extractedText: extracted.extractedText,
          },
    );
    added.push({
      id,
      kind: extracted.kind,
      name: extracted.name,
      mimeType: extracted.mimeType,
      size: extracted.size,
    });
  }
  return { added, errors };
}

export async function browserFilesToRaw(fileList: FileList | readonly File[]): Promise<RawChatFile[]> {
  const list = Array.from(fileList);
  const out: RawChatFile[] = [];
  for (const f of list) {
    const buf = await f.arrayBuffer();
    const fallbackName = f.type.startsWith('image/')
      ? 'capture-' + Date.now() + '.' + (f.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '')
      : 'fichier';
    out.push({
      name: f.name && f.name.trim() ? f.name : fallbackName,
      mimeType: f.type || undefined,
      bytes: new Uint8Array(buf),
    });
  }
  return out;
}

export async function readAssetBytes(uri: string, base64?: string | null): Promise<Uint8Array> {
  if (base64) return base64ToBytes(base64);
  if (typeof document !== 'undefined') {
    const res = await fetch(uri);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }
  const FileSystem = await import('expo-file-system');
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return base64ToBytes(b64);
}

export async function resolveChatAttachments(
  refs: readonly ChatAttachmentRef[] | undefined,
  loader: (id: string) => Promise<StoredChatAttachment | null> = loadChatAttachment,
  maxChars = AI_EXTRACTED_TEXT_MAX_CHARS,
): Promise<ResolvedChatAttachments> {
  if (!refs || refs.length === 0) {
    return { fileContextBlock: '', images: [], warnings: [] };
  }
  const fileBlocks: string[] = [];
  const images: ChatImagePayload[] = [];
  const warnings: string[] = [];
  let used = 0;

  for (const ref of refs) {
    const stored = await loader(ref.id);
    if (!stored) {
      warnings.push('« ' + ref.name + ' » n’est pas disponible sur cet appareil.');
      continue;
    }
    if (ref.kind === 'image') {
      const parsed = stored.dataUrl ? parseDataUrl(stored.dataUrl) : null;
      if (!parsed || !stored.dataUrl) {
        warnings.push('L’image « ' + ref.name + ' » n’a pas pu être relue.');
        continue;
      }
      images.push({ mimeType: parsed.mimeType, base64: parsed.base64, dataUrl: stored.dataUrl });
      continue;
    }
    const text = stored.extractedText ?? '';
    if (!text.trim()) {
      warnings.push('« ' + ref.name + ' » ne contient pas de texte lisible.');
      continue;
    }
    if (used >= maxChars) {
      warnings.push('« ' + ref.name + ' » ignoré : limite de taille atteinte.');
      continue;
    }
    const remaining = maxChars - used;
    const truncated = text.length > remaining;
    const body = truncated ? text.slice(0, remaining) + '\n… (tronqué)' : text;
    used += truncated ? remaining : text.length;
    fileBlocks.push('[FICHIER JOINT : ' + ref.name + ']\n' + body);
    if (truncated) warnings.push('Le texte joint a été tronqué (limite de ' + maxChars + ' caractères).');
  }

  return {
    fileContextBlock: fileBlocks.join('\n\n'),
    images,
    warnings,
  };
}

export function buildUserMessageForModel(text: string, resolved: ResolvedChatAttachments): string {
  const trimmed = text.trim();
  if (resolved.fileContextBlock) {
    return trimmed ? trimmed + '\n\n' + resolved.fileContextBlock : resolved.fileContextBlock;
  }
  if (trimmed) return trimmed;
  if (resolved.images.length > 0) return 'Voici une ou plusieurs images jointes.';
  return '';
}

export function historyLineWithAttachments(content: string, attachments?: readonly ChatAttachmentRef[]): string {
  if (!attachments || attachments.length === 0) return content;
  const labels = attachments.map((a) => (a.kind === 'image' ? 'image « ' + a.name + ' »' : 'fichier « ' + a.name + ' »')).join(', ');
  const trimmed = content.trim();
  const suffix = '[Pièces jointes : ' + labels + ']';
  return trimmed ? trimmed + '\n' + suffix : suffix;
}
