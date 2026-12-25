// services/attachmentExtract.ts — lecture et extraction de pièces jointes (conversations normales)
//////////////////////////////////////////////////////////////////////////////
//
// Module PUR (zéro dépendance native) qui prépare une pièce jointe externe
// (image, fichier texte/.md/.mdx, PDF, Word .docx) pour l'Assistant IA :
//   • Images : vérifiées et conservées en data URL (pour les modèles vision).
//   • Texte / Markdown / MDX / code : décodées en UTF-8.
//   • Word (.docx) : archive ZIP (Stored ou Deflate) → word/document.xml → texte.
//   • PDF (.pdf) : flux non compressés ou FlateDecode → opérateurs texte + CMap.
//   • Fichier illisible, chiffré, scanné sans texte ou format inconnu : renvoie
//     une erreur explicite en français, jamais un échec silencieux.
//
//////////////////////////////////////////////////////////////////////////////

export const AI_EXTERNAL_MAX_BYTES = 15 * 1024 * 1024; // 15 Mo brut
export const AI_IMAGE_MAX_BYTES = 6 * 1024 * 1024; // 6 Mo après éventuelle réduction
export const AI_EXTRACTED_TEXT_MAX_CHARS = 32_000;

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] as const;

export const TEXT_EXTENSIONS = [
  'txt', 'md', 'mdx', 'markdown', 'json', 'csv', 'tsv', 'yml', 'yaml', 'toml',
  'xml', 'html', 'htm', 'css', 'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs',
  'py', 'rs', 'go', 'java', 'kt', 'swift', 'c', 'cpp', 'h', 'hpp', 'cs',
  'sql', 'sh', 'bash', 'zsh', 'ini', 'conf', 'cfg', 'env', 'log', 'tex', 'rtf',
] as const;

export const AI_FILE_ACCEPT_WEB = [
  'image/*',
  '.pdf',
  '.docx',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/*',
  ...TEXT_EXTENSIONS.map((e) => '.' + e),
].join(',');

export type ExtractedExternalFile =
  | {
      ok: true;
      kind: 'image';
      name: string;
      mimeType: string;
      size: number;
      dataUrl: string;
    }
  | {
      ok: true;
      kind: 'file';
      name: string;
      mimeType: string;
      size: number;
      extractedText: string;
      truncated: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function fileExt(name: string): string {
  const clean = name.trim();
  const idx = clean.lastIndexOf('.');
  return idx > 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

export function guessMimeType(name: string, provided?: string | null): string {
  const p = (provided ?? '').trim().toLowerCase();
  if (p && p !== 'application/octet-stream') return p;
  const ext = fileExt(name);
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === 'md' || ext === 'mdx' || ext === 'markdown') return 'text/markdown';
  if (ext === 'json') return 'application/json';
  if (ext === 'csv') return 'text/csv';
  if (ext === 'html' || ext === 'htm') return 'text/html';
  if (ext === 'xml') return 'application/xml';
  if ((TEXT_EXTENSIONS as readonly string[]).includes(ext)) return 'text/plain';
  return p || 'application/octet-stream';
}

export function isImageFile(name: string, mimeType?: string | null): boolean {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  return (IMAGE_EXTENSIONS as readonly string[]).includes(fileExt(name));
}

export function isTextFile(name: string, mimeType?: string | null): boolean {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || mime === 'application/javascript') {
    return true;
  }
  return (TEXT_EXTENSIONS as readonly string[]).includes(fileExt(name));
}

export function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += alphabet[(n >> 18) & 63];
    out += alphabet[(n >> 12) & 63];
    out += i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? alphabet[n & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  const table = new Int16Array(128).fill(-1);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i += 1) table[alphabet.charCodeAt(i)] = i;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((clean.length * 3) / 4 - pad);
  let pos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = table[clean.charCodeAt(i)] ?? 0;
    const b = table[clean.charCodeAt(i + 1)] ?? 0;
    const c = clean[i + 2] === '=' ? 0 : (table[clean.charCodeAt(i + 2)] ?? 0);
    const d = clean[i + 3] === '=' ? 0 : (table[clean.charCodeAt(i + 3)] ?? 0);
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (pos < out.length) out[pos++] = (n >> 16) & 255;
    if (pos < out.length) out[pos++] = (n >> 8) & 255;
    if (pos < out.length) out[pos++] = n & 255;
  }
  return out;
}

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2].replace(/\s+/g, '') };
}

//////// 1. Décompression Deflate RFC 1951 (pure JS, compatible Android/Web) //

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

type HuffTree = { counts: Int32Array; symbols: Int32Array; maxLen: number };

function buildHuffman(lengths: Int32Array, count: number): HuffTree {
  const counts = new Int32Array(16);
  let maxLen = 0;
  for (let i = 0; i < count; i += 1) {
    const l = lengths[i];
    if (l > 0) {
      counts[l] += 1;
      if (l > maxLen) maxLen = l;
    }
  }
  const offsets = new Int32Array(16);
  for (let i = 1; i < 15; i += 1) offsets[i + 1] = offsets[i] + counts[i];
  const symbols = new Int32Array(count);
  for (let i = 0; i < count; i += 1) {
    const l = lengths[i];
    if (l > 0) symbols[offsets[l]++] = i;
  }
  return { counts, symbols, maxLen };
}

const FIXED_LIT = (() => {
  const l = new Int32Array(288);
  for (let i = 0; i <= 143; i += 1) l[i] = 8;
  for (let i = 144; i <= 255; i += 1) l[i] = 9;
  for (let i = 256; i <= 279; i += 1) l[i] = 7;
  for (let i = 280; i <= 287; i += 1) l[i] = 8;
  return buildHuffman(l, 288);
})();

const FIXED_DIST = (() => {
  const l = new Int32Array(32);
  l.fill(5);
  return buildHuffman(l, 32);
})();

export function inflateRaw(src: Uint8Array, maxOutputBytes = 16 * 1024 * 1024): Uint8Array {
  let bytePos = 0;
  let bitBuf = 0;
  let bitCount = 0;

  const readBits = (n: number): number => {
    while (bitCount < n) {
      if (bytePos >= src.length) throw new Error('Flux compressé tronqué.');
      bitBuf |= src[bytePos++] << bitCount;
      bitCount += 8;
    }
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  };

  const decodeSym = (tree: HuffTree): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= tree.maxLen; len += 1) {
      code |= readBits(1);
      const count = tree.counts[len];
      if (code - count < first) return tree.symbols[index + (code - first)];
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error('Code Huffman invalide.');
  };

  let out = new Uint8Array(Math.min(Math.max(src.length * 3, 256), maxOutputBytes));
  let outLen = 0;
  const ensure = (extra: number) => {
    if (outLen + extra > maxOutputBytes) throw new Error('Fichier décompressé trop volumineux.');
    if (outLen + extra <= out.length) return;
    const next = new Uint8Array(Math.min(Math.max(out.length * 2, outLen + extra), maxOutputBytes));
    next.set(out.subarray(0, outLen));
    out = next;
  };

  let bfinal = 0;
  while (!bfinal) {
    bfinal = readBits(1);
    const btype = readBits(2);
    if (btype === 0) {
      bitBuf = 0;
      bitCount = 0;
      if (bytePos + 4 > src.length) throw new Error('Bloc non compressé tronqué.');
      const len = src[bytePos] | (src[bytePos + 1] << 8);
      const nlen = src[bytePos + 2] | (src[bytePos + 3] << 8);
      bytePos += 4;
      if ((len ^ 0xffff) !== nlen) throw new Error('Bloc non compressé corrompu.');
      if (bytePos + len > src.length) throw new Error('Données non compressées tronquées.');
      ensure(len);
      out.set(src.subarray(bytePos, bytePos + len), outLen);
      outLen += len;
      bytePos += len;
      continue;
    }
    let litTree: HuffTree;
    let distTree: HuffTree;
    if (btype === 1) {
      litTree = FIXED_LIT;
      distTree = FIXED_DIST;
    } else if (btype === 2) {
      const hlit = readBits(5) + 257;
      const hdist = readBits(5) + 1;
      const hclen = readBits(4) + 4;
      const clLens = new Int32Array(19);
      for (let i = 0; i < hclen; i += 1) clLens[CL_ORDER[i]] = readBits(3);
      const clTree = buildHuffman(clLens, 19);
      const allLens = new Int32Array(hlit + hdist);
      let idx = 0;
      while (idx < hlit + hdist) {
        const sym = decodeSym(clTree);
        if (sym < 16) {
          allLens[idx++] = sym;
        } else if (sym === 16) {
          if (idx === 0) throw new Error('Répétition Huffman invalide.');
          const rep = readBits(2) + 3;
          const prev = allLens[idx - 1];
          for (let r = 0; r < rep && idx < hlit + hdist; r += 1) allLens[idx++] = prev;
        } else if (sym === 17) {
          const rep = readBits(3) + 3;
          for (let r = 0; r < rep && idx < hlit + hdist; r += 1) allLens[idx++] = 0;
        } else if (sym === 18) {
          const rep = readBits(7) + 11;
          for (let r = 0; r < rep && idx < hlit + hdist; r += 1) allLens[idx++] = 0;
        }
      }
      litTree = buildHuffman(allLens.subarray(0, hlit), hlit);
      distTree = buildHuffman(allLens.subarray(hlit, hlit + hdist), hdist);
    } else {
      throw new Error('Type de bloc Deflate inconnu.');
    }

    for (;;) {
      const sym = decodeSym(litTree);
      if (sym < 256) {
        ensure(1);
        out[outLen++] = sym;
      } else if (sym === 256) {
        break;
      } else {
        const lenIdx = sym - 257;
        if (lenIdx < 0 || lenIdx >= LEN_BASE.length) throw new Error('Longueur LZ77 invalide.');
        const length = LEN_BASE[lenIdx] + (LEN_EXTRA[lenIdx] ? readBits(LEN_EXTRA[lenIdx]) : 0);
        const distSym = decodeSym(distTree);
        if (distSym < 0 || distSym >= DIST_BASE.length) throw new Error('Distance LZ77 invalide.');
        const dist = DIST_BASE[distSym] + (DIST_EXTRA[distSym] ? readBits(DIST_EXTRA[distSym]) : 0);
        if (dist > outLen) throw new Error('Référence LZ77 hors limites.');
        ensure(length);
        for (let k = 0; k < length; k += 1) {
          out[outLen] = out[outLen - dist];
          outLen += 1;
        }
      }
    }
  }
  return out.subarray(0, outLen);
}

export function inflateZlib(src: Uint8Array): Uint8Array {
  if (src.length < 2) throw new Error('Flux zlib trop court.');
  const cmf = src[0];
  const flg = src[1];
  if ((cmf & 0x0f) !== 8 || ((cmf << 8) + flg) % 31 !== 0) {
    return inflateRaw(src);
  }
  const offset = (flg & 0x20) !== 0 ? 6 : 2;
  return inflateRaw(src.subarray(offset));
}

//////// 2. Extraction Word (.docx) ///////////////////////////////////////////

function readU16(bytes: Uint8Array, pos: number): number {
  return bytes[pos] | (bytes[pos + 1] << 8);
}

function readU32(bytes: Uint8Array, pos: number): number {
  return (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
}

function findZipEntry(bytes: Uint8Array, wantedPath: string): Uint8Array | null {
  const decoder = new TextDecoder('utf-8');
  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i -= 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd >= 0) {
    const cdSize = readU32(bytes, eocd + 12);
    const cdOffset = readU32(bytes, eocd + 16);
    let pos = cdOffset;
    const end = Math.min(bytes.length, cdOffset + cdSize);
    while (pos + 46 <= end) {
      if (readU32(bytes, pos) !== 0x02014b50) break;
      const method = readU16(bytes, pos + 10);
      const compSize = readU32(bytes, pos + 20);
      const nameLen = readU16(bytes, pos + 28);
      const extraLen = readU16(bytes, pos + 30);
      const commentLen = readU16(bytes, pos + 32);
      const localOffset = readU32(bytes, pos + 42);
      const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      if (entryName === wantedPath) {
        if (localOffset + 30 > bytes.length || readU32(bytes, localOffset) !== 0x04034b50) return null;
        const lNameLen = readU16(bytes, localOffset + 26);
        const lExtraLen = readU16(bytes, localOffset + 28);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        const slice = bytes.subarray(dataStart, dataStart + compSize);
        if (method === 0) return slice;
        if (method === 8) return inflateRaw(slice);
        throw new Error('Méthode de compression ZIP non prise en charge (' + method + ').');
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
  }
  return null;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function extractDocxText(bytes: Uint8Array): { ok: true; text: string } | { ok: false; error: string } {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return { ok: false, error: 'Ce fichier .docx ne semble pas être un document Word valide.' };
  }
  let xmlBytes: Uint8Array | null;
  try {
    xmlBytes = findZipEntry(bytes, 'word/document.xml');
  } catch (err) {
    return { ok: false, error: 'Impossible de lire le fichier Word (.docx) : ' + (err instanceof Error ? err.message : String(err)) };
  }
  if (!xmlBytes) {
    return { ok: false, error: 'Document Word (.docx) incomplet : contenu principal introuvable.' };
  }
  const xml = new TextDecoder('utf-8').decode(xmlBytes);
  const paragraphs: string[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(xml)) !== null) {
    const inner = match[1]
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<w:cr\b[^>]*\/>/g, '\n');
    let line = '';
    const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      line += decodeXmlEntities(tMatch[1]);
    }
    const trimmed = line.replace(/[ \t]+$/g, '');
    if (trimmed) paragraphs.push(trimmed);
  }
  const text = paragraphs.join('\n').trim();
  if (!text) {
    return { ok: false, error: 'Ce document Word (.docx) ne contient aucun texte lisible.' };
  }
  return { ok: true, text };
}

//////// 3. Extraction PDF (.pdf) /////////////////////////////////////////////

function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, Math.min(bytes.length, i + chunk));
    out += String.fromCharCode(...sub);
  }
  return out;
}

function decodePdfLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '\n') {
      // continuation de ligne
    } else if (next === '\r') {
      if (raw[i + 1] === '\n') i += 1;
    } else if (next >= '0' && next <= '7') {
      let oct = next;
      if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
      if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8) & 0xff);
    } else {
      out += next;
    }
  }
  return out;
}

function decodePdfHex(hex: string, cmap: Map<number, string>): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const padded = clean.length % 2 === 1 ? clean + '0' : clean;
  if (padded.length >= 4 && padded.slice(0, 4).toUpperCase() === 'FEFF') {
    let out = '';
    for (let i = 4; i + 3 < padded.length; i += 4) {
      out += String.fromCharCode(parseInt(padded.slice(i, i + 4), 16));
    }
    return out;
  }
  if (cmap.size > 0 && padded.length % 4 === 0) {
    let out = '';
    let hits = 0;
    for (let i = 0; i + 3 < padded.length; i += 4) {
      const code = parseInt(padded.slice(i, i + 4), 16);
      const mapped = cmap.get(code);
      if (mapped !== undefined) {
        out += mapped;
        hits += 1;
      } else {
        out += code >= 32 && code <= 0xffff ? String.fromCharCode(code) : '';
      }
    }
    if (hits > 0) return out;
  }
  let out = '';
  for (let i = 0; i + 1 < padded.length; i += 2) {
    const code = parseInt(padded.slice(i, i + 2), 16);
    const mapped = cmap.get(code);
    out += mapped !== undefined ? mapped : String.fromCharCode(code);
  }
  return out;
}

function parseToUnicodeCMap(text: string, target: Map<number, string>): void {
  const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
  let m: RegExpExecArray | null;
  while ((m = bfchar.exec(text)) !== null) {
    const pair = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let p: RegExpExecArray | null;
    while ((p = pair.exec(m[1])) !== null) {
      const src = parseInt(p[1], 16);
      const dstHex = p[2];
      let dst = '';
      for (let i = 0; i + 3 < dstHex.length; i += 4) {
        dst += String.fromCharCode(parseInt(dstHex.slice(i, i + 4), 16));
      }
      if (!dst && dstHex.length === 2) dst = String.fromCharCode(parseInt(dstHex, 16));
      if (dst) target.set(src, dst);
    }
  }
  const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrange.exec(text)) !== null) {
    const row = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let r: RegExpExecArray | null;
    while ((r = row.exec(m[1])) !== null) {
      const start = parseInt(r[1], 16);
      const end = Math.min(start + 512, parseInt(r[2], 16));
      let dst = parseInt(r[3], 16);
      for (let code = start; code <= end; code += 1) {
        target.set(code, String.fromCodePoint(dst++));
      }
    }
  }
}

function extractTextFromPdfContentStream(content: string, cmap: Map<number, string>): string {
  const out: string[] = [];
  const btRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  let block: RegExpExecArray | null;
  while ((block = btRegex.exec(content)) !== null) {
    const body = block[1];
    let current = '';
    let i = 0;
    const readLiteral = (): string => {
      i += 1;
      let depth = 1;
      let raw = '';
      while (i < body.length && depth > 0) {
        const ch = body[i];
        if (ch === '\\' && i + 1 < body.length) {
          raw += ch + body[i + 1];
          i += 2;
          continue;
        }
        if (ch === '(') depth += 1;
        else if (ch === ')') {
          depth -= 1;
          if (depth === 0) {
            i += 1;
            break;
          }
        }
        raw += ch;
        i += 1;
      }
      return decodePdfLiteral(raw);
    };
    const readHex = (): string => {
      i += 1;
      const start = i;
      while (i < body.length && body[i] !== '>') i += 1;
      const hex = body.slice(start, i);
      if (body[i] === '>') i += 1;
      return decodePdfHex(hex, cmap);
    };

    const tokens: { kind: 'str' | 'arr' | 'op'; value: string }[] = [];
    while (i < body.length) {
      const ch = body[i];
      if (/\s/.test(ch)) {
        i += 1;
        continue;
      }
      if (ch === '(') {
        tokens.push({ kind: 'str', value: readLiteral() });
      } else if (ch === '<' && body[i + 1] !== '<') {
        tokens.push({ kind: 'str', value: readHex() });
      } else if (ch === '[') {
        i += 1;
        let arrText = '';
        while (i < body.length && body[i] !== ']') {
          if (body[i] === '(') arrText += readLiteral();
          else if (body[i] === '<' && body[i + 1] !== '<') arrText += readHex();
          else if (body[i] === '-' || (body[i] >= '0' && body[i] <= '9')) {
            const start = i;
            while (i < body.length && /[-0-9.]/.test(body[i])) i += 1;
            const num = parseFloat(body.slice(start, i));
            if (Number.isFinite(num) && num < -120) arrText += ' ';
          } else {
            i += 1;
          }
        }
        if (body[i] === ']') i += 1;
        tokens.push({ kind: 'arr', value: arrText });
      } else {
        const start = i;
        while (i < body.length && !/[\s()<>[\]/]/.test(body[i])) i += 1;
        if (i === start) i += 1;
        else tokens.push({ kind: 'op', value: body.slice(start, i) });
      }
    }

    for (let t = 0; t < tokens.length; t += 1) {
      const tok = tokens[t];
      if (tok.kind !== 'op') continue;
      if (tok.value === 'Tj' || tok.value === "'" || tok.value === '"') {
        if (tok.value !== 'Tj' && current) current += '\n';
        const prev = tokens[t - 1];
        if (prev && prev.kind === 'str') current += prev.value;
      } else if (tok.value === 'TJ') {
        const prev = tokens[t - 1];
        if (prev && prev.kind === 'arr') current += prev.value;
      } else if (tok.value === 'T*' || tok.value === 'Td' || tok.value === 'TD') {
        if (current && !current.endsWith('\n') && !current.endsWith(' ')) current += '\n';
      }
    }
    const clean = current.replace(/[ \t]+\n/g, '\n').trim();
    if (clean) out.push(clean);
  }
  return out.join('\n');
}

export function extractPdfText(bytes: Uint8Array): { ok: true; text: string } | { ok: false; error: string } {
  const head = bytesToLatin1(bytes.subarray(0, Math.min(1024, bytes.length)));
  if (!head.includes('%PDF-')) {
    return { ok: false, error: 'Ce fichier .pdf ne semble pas être un PDF valide.' };
  }
  const full = bytesToLatin1(bytes);
  if (/\/Encrypt\b/.test(full)) {
    return { ok: false, error: 'Ce PDF est protégé par mot de passe : impossible d’en extraire le texte.' };
  }

  const decodedStreams: string[] = [];
  const cmap = new Map<number, string>();

  const streamRe = /<<([\s\S]*?)>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(full)) !== null) {
    const dict = match[1];
    const dataStart = match.index + match[0].length;
    const endIdx = full.indexOf('endstream', dataStart);
    if (endIdx < 0) break;
    let dataEnd = endIdx;
    while (dataEnd > dataStart && (bytes[dataEnd - 1] === 0x0a || bytes[dataEnd - 1] === 0x0d)) dataEnd -= 1;
    const rawSlice = bytes.subarray(dataStart, dataEnd);
    const isFlate = /\/FlateDecode\b/.test(dict);
    const isImage = /\/Subtype\s*\/Image\b/.test(dict);
    if (isImage) continue;

    let decodedText: string | null = null;
    if (isFlate) {
      try {
        decodedText = bytesToLatin1(inflateZlib(rawSlice));
      } catch {
        decodedText = null;
      }
    } else if (!/\/Filter\b/.test(dict)) {
      decodedText = bytesToLatin1(rawSlice);
    }

    if (decodedText) {
      if (decodedText.includes('beginbfchar') || decodedText.includes('beginbfrange')) {
        parseToUnicodeCMap(decodedText, cmap);
      } else if (decodedText.includes('BT') && decodedText.includes('ET')) {
        decodedStreams.push(decodedText);
      }
    }
    streamRe.lastIndex = endIdx + 9;
  }

  const parts = decodedStreams
    .map((s) => extractTextFromPdfContentStream(s, cmap))
    .filter((s) => s.trim().length > 0);
  const text = parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) {
    return {
      ok: false,
      error: 'Ce PDF ne contient pas de texte extractible (par exemple un document scanné en image).',
    };
  }
  return { ok: true, text };
}

//////// 4. Point d'entrée unifié /////////////////////////////////////////////

export function extractExternalFile(input: {
  name: string;
  mimeType?: string | null;
  bytes: Uint8Array;
  maxTextChars?: number;
}): ExtractedExternalFile {
  const name = (input.name || 'fichier').trim() || 'fichier';
  const size = input.bytes.byteLength;
  if (size === 0) {
    return { ok: false, error: 'Le fichier « ' + name + ' » est vide.' };
  }
  if (size > AI_EXTERNAL_MAX_BYTES) {
    return { ok: false, error: 'Le fichier « ' + name + ' » dépasse la limite de 15 Mo.' };
  }

  const mimeType = guessMimeType(name, input.mimeType);
  const ext = fileExt(name);

  if (isImageFile(name, mimeType)) {
    if (size > AI_IMAGE_MAX_BYTES) {
      return { ok: false, error: 'L’image « ' + name + ' » est trop lourde (maximum 6 Mo).' };
    }
    const b64 = bytesToBase64(input.bytes);
    return {
      ok: true,
      kind: 'image',
      name,
      mimeType,
      size,
      dataUrl: 'data:' + mimeType + ';base64,' + b64,
    };
  }

  const cap = input.maxTextChars ?? AI_EXTRACTED_TEXT_MAX_CHARS;
  const finishText = (raw: string): ExtractedExternalFile => {
    const clean = raw.replace(/\r\n/g, '\n').trim();
    if (!clean) {
      return { ok: false, error: 'Le fichier « ' + name + ' » ne contient pas de texte lisible.' };
    }
    const truncated = clean.length > cap;
    const extractedText = truncated ? clean.slice(0, cap) + '\n… (tronqué)' : clean;
    return { ok: true, kind: 'file', name, mimeType, size, extractedText, truncated };
  };

  if (ext === 'docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const res = extractDocxText(input.bytes);
    return res.ok ? finishText(res.text) : res;
  }

  if (ext === 'pdf' || mimeType === 'application/pdf') {
    const res = extractPdfText(input.bytes);
    return res.ok ? finishText(res.text) : res;
  }

  if (isTextFile(name, mimeType)) {
    try {
      const text = new TextDecoder('utf-8', { fatal: false }).decode(input.bytes);
      return finishText(text);
    } catch {
      return { ok: false, error: 'Impossible de décoder le fichier texte « ' + name + ' ».' };
    }
  }

  return {
    ok: false,
    error: 'Format non pris en charge pour « ' + name + ' ». Formats acceptés : images, texte, .md, .mdx, .pdf et .docx.',
  };
}


//////// 5. Compatibilité anciens messages « [IMAGE JOINTE …] » //////////////

export type LegacyImageBadge = {
  name: string;
  dimensions?: string;
  uri?: string;
};

/**
 * Extrait les anciens blocs « [PIÈCE JOINTE: nom]\n[IMAGE JOINTE: nom — LxHpx]\nURI: … »
 * pour les afficher proprement sans casser les anciennes conversations.
 */
export function parseLegacyImageMessage(content: string): {
  cleanText: string;
  legacyImages: LegacyImageBadge[];
} {
  if (!content.includes('[IMAGE JOINTE:')) {
    return { cleanText: content, legacyImages: [] };
  }
  const legacyImages: LegacyImageBadge[] = [];
  const blockRe = /(?:\[PIÈCE JOINTE:\s*([^\]]+)\]\s*\n)?\[IMAGE JOINTE:\s*([^\]—]+?)(?:\s*—\s*([^\]]+))?\][ \t]*(?:\nURI:\s*([^\n]+))?/g;
  const cleanText = content
    .replace(blockRe, (_full, wrapperName, imgName, dims, uri) => {
      legacyImages.push({
        name: String(imgName || wrapperName || 'image').trim(),
        dimensions: dims ? String(dims).trim() : undefined,
        uri: uri ? String(uri).trim() : undefined,
      });
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanText, legacyImages };
}
