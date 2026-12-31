import { crc32, inflateSync } from 'node:zlib';

/**
 * Structural inspection and sanitisation of customer uploads (docs/10 §5, threat T9).
 *
 * Only JPEG, PNG and PDF are accepted. The declared type must match the magic bytes (a photo
 * saved as .png that is really a JPEG, or the other way round, is read as what it is), the
 * container must parse completely, metadata that leaks location or hides payloads is removed
 * (images are rebuilt from their required segments, so whatever a phone appends after the
 * picture — Samsung's trailer, a second HDR or depth image — is left behind, never stored), and
 * PDFs with active content or polyglot markers are rejected. Malware scanning runs separately,
 * over the file as it arrived.
 */
export const ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

export type RejectReason =
  | 'TYPE_MISMATCH'
  | 'MALFORMED'
  | 'TRAILING_DATA'
  | 'ACTIVE_CONTENT'
  | 'EMBEDDED_CONTENT'
  | 'SIZE_MISMATCH'
  | 'HASH_MISMATCH'
  | 'TOO_LARGE'
  | 'MALWARE';

export type InspectionResult =
  { ok: true; contentType: AllowedContentType; sanitized: Buffer } | { ok: false; reason: RejectReason };

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isAllowedContentType(value: string): value is AllowedContentType {
  return (ALLOWED_CONTENT_TYPES as readonly string[]).includes(value);
}

export function sniffContentType(buf: Buffer): AllowedContentType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (buf.length >= 8 && /^%PDF-[12]\.\d/.test(buf.subarray(0, 8).toString('latin1')))
    return 'application/pdf';
  return null;
}

const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png'];

export function inspectAndSanitize(buf: Buffer, declared: AllowedContentType): InspectionResult {
  const sniffed = sniffContentType(buf);
  // A picture is read as the picture it is; a PDF never passes as an image or the reverse.
  const sameKind = sniffed !== null && IMAGE_TYPES.includes(sniffed) && IMAGE_TYPES.includes(declared);
  if (sniffed === null || (sniffed !== declared && !sameKind)) return { ok: false, reason: 'TYPE_MISMATCH' };
  let result: InspectionResult;
  switch (sniffed) {
    case 'image/jpeg':
      result = sanitizeJpeg(buf);
      break;
    case 'image/png':
      result = sanitizePng(buf);
      break;
    case 'application/pdf':
      result = inspectPdf(buf);
      break;
  }
  if (result.ok && sniffed !== 'application/pdf' && containsScriptMarkers(result.sanitized)) {
    return { ok: false, reason: 'ACTIVE_CONTENT' };
  }
  return result;
}

// ---------------------------------------------------------------------------
// JPEG: rebuild from required segments; drop EXIF/XMP (APP1), IPTC (APP13), comments, and
// anything after the end-of-image marker.
// ---------------------------------------------------------------------------
const JPEG_KEEP_APP = new Set([0xe0 /* JFIF */, 0xe2 /* ICC */, 0xee /* Adobe */]);

function sanitizeJpeg(buf: Buffer): InspectionResult {
  const out: Buffer[] = [buf.subarray(0, 2)]; // SOI
  let i = 2;
  let sawFrame = false;
  let sawScan = false;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return { ok: false, reason: 'MALFORMED' };
    while (i < buf.length && buf[i] === 0xff) i++; // fill bytes
    if (i >= buf.length) return { ok: false, reason: 'MALFORMED' };
    const marker = buf[i]!;
    i++;
    if (marker === 0xd9) {
      // EOI. Phones append data after it (Samsung's trailer, a second image for HDR or depth):
      // the picture ends here, and the rebuilt file ends with it.
      out.push(Buffer.from([0xff, 0xd9]));
      if (!sawFrame || !sawScan) return { ok: false, reason: 'MALFORMED' };
      return { ok: true, contentType: 'image/jpeg', sanitized: Buffer.concat(out) };
    }
    if (marker === 0xd8 || marker === 0x00) return { ok: false, reason: 'MALFORMED' };
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (i + 2 > buf.length) return { ok: false, reason: 'MALFORMED' };
    const len = buf.readUInt16BE(i);
    if (len < 2 || i + len > buf.length) return { ok: false, reason: 'MALFORMED' };
    const segment = buf.subarray(i - 2, i + len);
    i += len;
    if (isSof(marker)) sawFrame = true;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const drop = marker === 0xfe || (isApp && !JPEG_KEEP_APP.has(marker));
    if (!drop) out.push(segment);
    if (marker === 0xda) {
      // Entropy-coded data runs until the next marker that is not stuffing or a restart.
      sawScan = true;
      const start = i;
      while (i < buf.length) {
        if (buf[i] === 0xff && i + 1 < buf.length) {
          const next = buf[i + 1]!;
          if (next !== 0x00 && !(next >= 0xd0 && next <= 0xd7) && next !== 0xff) break;
        }
        i++;
      }
      if (i >= buf.length) return { ok: false, reason: 'MALFORMED' };
      out.push(buf.subarray(start, i));
    }
  }
  return { ok: false, reason: 'MALFORMED' };
}

function isSof(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

// ---------------------------------------------------------------------------
// PNG: verify every chunk CRC, keep rendering chunks only, end at IEND (whatever follows it is
// left behind).
// ---------------------------------------------------------------------------
const PNG_KEEP = new Set([
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'gAMA',
  'cHRM',
  'sRGB',
  'iCCP',
  'sBIT',
  'pHYs',
]);

function sanitizePng(buf: Buffer): InspectionResult {
  const out: Buffer[] = [PNG_SIGNATURE];
  let i = 8;
  let first = true;
  let sawData = false;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    if (len > 0x7fffffff || i + 12 + len > buf.length) return { ok: false, reason: 'MALFORMED' };
    const type = buf.subarray(i + 4, i + 8).toString('latin1');
    if (!/^[A-Za-z]{4}$/.test(type)) return { ok: false, reason: 'MALFORMED' };
    const crcExpected = buf.readUInt32BE(i + 8 + len);
    if (crc32(buf.subarray(i + 4, i + 8 + len)) !== crcExpected) return { ok: false, reason: 'MALFORMED' };
    if (first && type !== 'IHDR') return { ok: false, reason: 'MALFORMED' };
    first = false;
    const chunk = buf.subarray(i, i + 12 + len);
    i += 12 + len;
    if (type === 'IDAT') sawData = true;
    if (PNG_KEEP.has(type)) out.push(chunk);
    else if (type[0] === type[0]!.toUpperCase()) return { ok: false, reason: 'MALFORMED' }; // unknown critical chunk
    if (type === 'IEND') {
      if (!sawData) return { ok: false, reason: 'MALFORMED' };
      return { ok: true, contentType: 'image/png', sanitized: Buffer.concat(out) };
    }
  }
  return { ok: false, reason: 'MALFORMED' };
}

// ---------------------------------------------------------------------------
// PDF: header at byte 0, nothing after the final %%EOF, no active content or embedded files
// (including inside compressed object streams), no HTML or ZIP polyglot markers.
// ---------------------------------------------------------------------------
const PDF_FORBIDDEN_NAMES = new Set([
  'JavaScript',
  'JS',
  'Launch',
  'EmbeddedFile',
  'EmbeddedFiles',
  'RichMedia',
  'XFA',
  'AA',
  'SubmitForm',
  'ImportData',
  'GoToE',
]);
const MAX_INFLATED_BYTES = 32 * 1024 * 1024;
const ZIP_LOCAL_HEADER = 'PK\u0003\u0004';
const STREAM_START = /stream\r?\n/g;
const MARKUP = /<\s*(html|script|svg|iframe)\b/i;

function inspectPdf(buf: Buffer): InspectionResult {
  const text = buf.toString('latin1');
  const tail = text.slice(-1024);
  const eof = tail.lastIndexOf('%%EOF');
  if (eof === -1) return { ok: false, reason: 'MALFORMED' };
  if (tail.slice(eof + 5).trim().length > 0) return { ok: false, reason: 'TRAILING_DATA' };

  // Split into object syntax (checked as text) and stream payloads. Binary payloads such as
  // embedded JPEG images are not text and are not pattern-matched; Flate payloads are inflated
  // within a budget because object streams can hide dictionaries.
  const parts: string[] = [];
  let budget = MAX_INFLATED_BYTES;
  let cursor = 0;
  const streamRe = new RegExp(STREAM_START.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = streamRe.exec(text)) !== null) {
    if (text.slice(Math.max(0, m.index - 3), m.index) === 'end') continue; // "endstream"
    const start = m.index + m[0].length;
    const end = text.indexOf('endstream', start);
    if (end === -1) return { ok: false, reason: 'MALFORMED' };
    parts.push(text.slice(cursor, start));
    const dict = text.slice(Math.max(0, m.index - 1024), m.index);
    if (dict.slice(dict.lastIndexOf('<<')).includes('/FlateDecode')) {
      let inflated: Buffer;
      try {
        inflated = inflateSync(buf.subarray(start, end), { maxOutputLength: Math.max(1, budget) });
      } catch {
        // Undecodable streams cannot be inspected: refuse rather than guess.
        return { ok: false, reason: budget <= 0 ? 'TOO_LARGE' : 'MALFORMED' };
      }
      budget -= inflated.length;
      parts.push(inflated.toString('latin1'));
    }
    cursor = end;
    streamRe.lastIndex = end + 'endstream'.length;
  }
  parts.push(text.slice(cursor));

  for (const part of parts) {
    if (part.includes(ZIP_LOCAL_HEADER) || MARKUP.test(part))
      return { ok: false, reason: 'EMBEDDED_CONTENT' };
    if (hasForbiddenPdfName(part)) return { ok: false, reason: 'ACTIVE_CONTENT' };
  }
  return { ok: true, contentType: 'application/pdf', sanitized: buf };
}

function hasForbiddenPdfName(text: string): boolean {
  const nameRe = /\/([^\s/[\]<>(){}%]+)/g;
  let m: RegExpExecArray | null;
  while ((m = nameRe.exec(text)) !== null) {
    // PDF names may hex-escape characters (/J#61vaScript); decode before comparing.
    const name = m[1]!.replace(/#([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    if (PDF_FORBIDDEN_NAMES.has(name)) return true;
  }
  return false;
}

function containsScriptMarkers(buf: Buffer): boolean {
  const lower = buf.toString('latin1').toLowerCase();
  return lower.includes('<script') || lower.includes('<?php');
}
