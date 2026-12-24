import { describe, expect, it, beforeEach } from 'vitest';
import { deflateRawSync, deflateSync } from 'node:zlib';

import {
  extractDocxText,
  extractExternalFile,
  extractPdfText,
  parseLegacyImageMessage,
} from '@/services/attachmentExtract';
import {
  deleteChatAttachment,
  loadChatAttachment,
  saveChatAttachment,
  setAttachmentStorageBackendForTests,
  type StoredChatAttachment,
} from '@/services/attachmentStorage';
import {
  buildUserMessageForModel,
  historyLineWithAttachments,
  resolveChatAttachments,
} from '@/services/chatAttachments';
import {
  formatLocalMessages,
  isVisionUnsupportedError,
  VISION_UNSUPPORTED_MESSAGE,
} from '@/services/localAI';
import type { ChatAttachmentRef } from '@/contexts/BotContext';

function makeZip(entries: { name: string; data: Uint8Array; deflate?: boolean }[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name);
    const comp = entry.deflate ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;
    const method = entry.deflate ? 8 : 0;

    const local = new Uint8Array(30 + nameBytes.length + comp.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, entry.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(comp, 30 + nameBytes.length);
    localParts.push(local);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    cdParts.push(cd);

    offset += local.length;
  }

  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + cdSize + eocd.length);
  let p = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

function makeSimplePdf(streamContent: string, compress: boolean): Uint8Array {
  const raw = new TextEncoder().encode(streamContent);
  const data = compress ? new Uint8Array(deflateSync(raw)) : raw;
  const header = new TextEncoder().encode(
    '%PDF-1.4\n1 0 obj\n<< /Length ' + data.length + (compress ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n',
  );
  const footer = new TextEncoder().encode('\nendstream\nendobj\n%%EOF\n');
  const out = new Uint8Array(header.length + data.length + footer.length);
  out.set(header, 0);
  out.set(data, header.length);
  out.set(footer, header.length + data.length);
  return out;
}

describe('attachmentExtract', () => {
  it('extrait images, texte, .md/.mdx, .docx et .pdf', () => {
    const img = extractExternalFile({ name: 'ecran.png', mimeType: 'image/png', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) });
    expect(img.ok).toBe(true);
    if (img.ok && img.kind === 'image') expect(img.dataUrl).toMatch(/^data:image\/png;base64,/);

    const mdx = extractExternalFile({ name: 'note.mdx', bytes: new TextEncoder().encode('# Salut\nContenu') });
    expect(mdx.ok).toBe(true);
    if (mdx.ok && mdx.kind === 'file') expect(mdx.extractedText).toContain('Contenu');

    const xml = '<w:document><w:body><w:p><w:r><w:t>Texte Word &amp; test</w:t></w:r></w:p></w:body></w:document>';
    const docx = extractDocxText(makeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml), deflate: true }]));
    expect(docx.ok).toBe(true);
    if (docx.ok) expect(docx.text).toBe('Texte Word & test');

    const pdf = extractPdfText(makeSimplePdf('BT /F1 12 Tf (Texte PDF compresse) Tj ET', true));
    expect(pdf.ok).toBe(true);
    if (pdf.ok) expect(pdf.text).toContain('Texte PDF compresse');
  });

  it('signale clairement les fichiers illisibles (PDF chiffré/scanné, docx cassé, format inconnu)', () => {
    const enc = extractPdfText(new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF'));
    expect(enc.ok).toBe(false);
    if (!enc.ok) expect(enc.error).toMatch(/mot de passe/i);

    const scan = extractPdfText(new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Subtype /Image >> stream\nX\nendstream endobj\n%%EOF'));
    expect(scan.ok).toBe(false);
    if (!scan.ok) expect(scan.error).toMatch(/texte extractible|scann/i);

    const badDocx = extractExternalFile({ name: 'bad.docx', bytes: new Uint8Array([1, 2, 3]) });
    expect(badDocx.ok).toBe(false);

    const unknown = extractExternalFile({ name: 'app.bin', bytes: new Uint8Array([0, 1, 2]) });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toMatch(/Format non pris en charge/i);
  });

  it('garde lisibles les anciens messages [IMAGE JOINTE …]', () => {
    const legacy = 'Regarde ça\n\n[PIÈCE JOINTE: capture.jpg]\n[IMAGE JOINTE: capture.jpg — 1280x720px]\nURI: file:///cache/capture.jpg';
    const parsed = parseLegacyImageMessage(legacy);
    expect(parsed.cleanText).toBe('Regarde ça');
    expect(parsed.legacyImages).toEqual([
      { name: 'capture.jpg', dimensions: '1280x720px', uri: 'file:///cache/capture.jpg' },
    ]);
  });
});

describe('attachmentStorage + resolveChatAttachments + localAI vision', () => {
  const mem = new Map<string, StoredChatAttachment>();

  beforeEach(() => {
    mem.clear();
    setAttachmentStorageBackendForTests({
      put: async (item) => { mem.set(item.id, item); },
      get: async (id) => mem.get(id) ?? null,
      remove: async (id) => { mem.delete(id); },
    });
  });

  it('résout plusieurs pièces jointes sans mettre de base64 dans les références', async () => {
    await saveChatAttachment({
      id: 'att_1',
      kind: 'image',
      name: 'screen.png',
      mimeType: 'image/png',
      size: 200,
      dataUrl: 'data:image/png;base64,AAAA',
    });
    await saveChatAttachment({
      id: 'att_2',
      kind: 'file',
      name: 'doc.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 500,
      extractedText: 'Contenu Word extrait.',
    });

    const refs: ChatAttachmentRef[] = [
      { id: 'att_1', kind: 'image', name: 'screen.png', mimeType: 'image/png', size: 200 },
      { id: 'att_2', kind: 'file', name: 'doc.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 500 },
    ];
    expect(JSON.stringify(refs)).not.toContain('AAAA');

    const resolved = await resolveChatAttachments(refs);
    expect(resolved.images).toHaveLength(1);
    expect(resolved.images[0].base64).toBe('AAAA');
    expect(resolved.fileContextBlock).toContain('Contenu Word extrait.');
    expect(buildUserMessageForModel('Analyse', resolved)).toContain('Analyse');
    expect(historyLineWithAttachments('Analyse', refs)).toContain('screen.png');

    await deleteChatAttachment('att_1');
    expect(await loadChatAttachment('att_1')).toBeNull();
  });

  it('formate image_url (OpenAI) et images[] (Ollama), et détecte les refus vision', () => {
    const img = { mimeType: 'image/png', base64: 'BBBB', dataUrl: 'data:image/png;base64,BBBB' };
    const openaiMsgs = formatLocalMessages([{ role: 'user', content: 'Quoi ?', images: [img] }], 'openai') as { content: unknown }[];
    expect(openaiMsgs[0].content).toEqual([
      { type: 'text', text: 'Quoi ?' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,BBBB' } },
    ]);

    const ollamaMsgs = formatLocalMessages([{ role: 'user', content: 'Quoi ?', images: [img] }], 'ollama') as { images?: string[] }[];
    expect(ollamaMsgs[0].images).toEqual(['BBBB']);

    expect(isVisionUnsupportedError(400, 'model does not support images')).toBe(true);
    expect(isVisionUnsupportedError(400, 'network timeout')).toBe(false);
    expect(VISION_UNSUPPORTED_MESSAGE).toMatch(/ne prend pas en charge les images/i);
  });
});
