/**
 * Minimal, structurally valid sample files for the upload pipeline tests (docs/13 SEC-04),
 * plus the hostile variants. Built in code so no binary fixtures live in the repository.
 */
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** 1×1 RGB PNG, optionally with an ancillary text chunk (stripped by sanitisation). */
export function samplePng(opts: { text?: string } = {}): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = deflateSync(Buffer.from([0, 0x2a, 0x7f, 0xd4]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    ...(opts.text ? [pngChunk('tEXt', Buffer.from(`Comment\0${opts.text}`, 'latin1'))] : []),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head[0] = 0xff;
  head[1] = marker;
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** Structurally valid baseline JPEG with an EXIF (APP1) segment that sanitisation must drop. */
export function sampleJpeg(opts: { exif?: string } = {}): Buffer {
  const sof = Buffer.from([8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
  const sos = Buffer.from([1, 1, 0, 0, 0x3f, 0]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    segment(0xe1, Buffer.from(`Exif\0\0${opts.exif ?? 'GPS 9.03N 38.74E'}`, 'latin1')),
    segment(0xc0, sof),
    segment(0xda, sos),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

/** A tiny decodable 12×16 baseline JPEG, made by a real encoder, for code that must draw the picture (PDFs). */
const DECODABLE_JPEG_BODY = Buffer.from(
  '/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQAAwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALQAjX//2Q==',
  'base64',
).subarray(2);

/** Like sampleJpeg (EXIF included), but a real picture that PDF and image libraries can decode. */
export function realJpeg(opts: { exif?: string } = {}): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe1, Buffer.from(`Exif\0\0${opts.exif ?? 'GPS 9.03N 38.74E'}`, 'latin1')),
    DECODABLE_JPEG_BODY,
  ]);
}

/** Minimal one-page PDF; `extra` is injected into the catalog dictionary. */
export function samplePdf(opts: { catalogExtra?: string; trailer?: string; stream?: Buffer } = {}): Buffer {
  const stream = opts.stream ?? Buffer.from('BT /F1 12 Tf 72 712 Td (Ekub) Tj ET', 'latin1');
  return Buffer.concat([
    Buffer.from('%PDF-1.7\n', 'latin1'),
    Buffer.from(`1 0 obj << /Type /Catalog /Pages 2 0 R ${opts.catalogExtra ?? ''} >> endobj\n`, 'latin1'),
    Buffer.from('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n', 'latin1'),
    Buffer.from(
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n',
      'latin1',
    ),
    Buffer.from(`4 0 obj << /Length ${stream.length} >> stream\n`, 'latin1'),
    stream,
    Buffer.from('\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1'),
    Buffer.from(opts.trailer ?? '', 'latin1'),
  ]);
}

/** PDF whose JavaScript action hides inside a FlateDecode object stream. */
export function pdfWithCompressedJs(): Buffer {
  const hidden = deflateSync(Buffer.from('<< /S /JavaScript /JS (app.alert(1)) >>', 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n', 'latin1'),
    Buffer.from(
      `5 0 obj << /Type /ObjStm /Filter /FlateDecode /Length ${hidden.length} >> stream\n`,
      'latin1',
    ),
    hidden,
    Buffer.from('\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1'),
  ]);
}

/** The EICAR test string, assembled at runtime so the repository never contains it verbatim. */
export function eicar(): Buffer {
  const parts = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', '$H+H*'];
  return Buffer.from(parts.join(''), 'latin1');
}

export const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');
