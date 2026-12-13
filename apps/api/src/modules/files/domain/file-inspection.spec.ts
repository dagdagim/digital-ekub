import {
  eicar,
  pdfWithCompressedJs,
  sampleJpeg,
  samplePdf,
  samplePng,
} from '../../../../test/fixtures/files';
import { inspectAndSanitize, sniffContentType } from './file-inspection';

describe('file inspection (SEC-04)', () => {
  it('sniffs by magic bytes, not by name or declared type', () => {
    expect(sniffContentType(samplePng())).toBe('image/png');
    expect(sniffContentType(sampleJpeg())).toBe('image/jpeg');
    expect(sniffContentType(samplePdf())).toBe('application/pdf');
    expect(sniffContentType(Buffer.from('MZ\x90\x00 not an image', 'latin1'))).toBeNull();
  });

  it('rejects a declared type that does not match the content', () => {
    expect(inspectAndSanitize(samplePdf(), 'image/png')).toEqual({ ok: false, reason: 'TYPE_MISMATCH' });
    expect(inspectAndSanitize(Buffer.from('<html>'), 'image/jpeg')).toEqual({
      ok: false,
      reason: 'TYPE_MISMATCH',
    });
  });

  it('accepts a clean PNG and strips ancillary text chunks', () => {
    const r = inspectAndSanitize(samplePng({ text: 'owner phone 0911' }), 'image/png');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sanitized.toString('latin1')).not.toContain('owner phone');
  });

  it('rejects a PNG with a broken CRC or data after IEND', () => {
    const corrupt = samplePng();
    corrupt[20] = corrupt[20]! ^ 0xff;
    expect(inspectAndSanitize(corrupt, 'image/png')).toEqual({ ok: false, reason: 'MALFORMED' });
    const polyglot = Buffer.concat([samplePng(), Buffer.from('PK\x03\x04zip payload', 'latin1')]);
    expect(inspectAndSanitize(polyglot, 'image/png')).toEqual({ ok: false, reason: 'TRAILING_DATA' });
  });

  it('accepts a clean JPEG and drops EXIF (location data)', () => {
    const r = inspectAndSanitize(sampleJpeg({ exif: 'GPS 9.03N' }), 'image/jpeg');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sanitized.toString('latin1')).not.toContain('Exif');
      expect(r.sanitized.toString('latin1')).toContain('JFIF');
    }
  });

  it('rejects JPEG polyglots: trailing data and script markers', () => {
    const trailing = Buffer.concat([sampleJpeg(), Buffer.from('<?php system($_GET[1]);', 'latin1')]);
    expect(inspectAndSanitize(trailing, 'image/jpeg')).toEqual({ ok: false, reason: 'TRAILING_DATA' });
    const inComment = sampleJpeg({ exif: 'x' });
    const withScriptInScan = Buffer.concat([
      inComment.subarray(0, inComment.length - 2),
      Buffer.from('<script>', 'latin1'),
      Buffer.from([0xff, 0xd9]),
    ]);
    expect(inspectAndSanitize(withScriptInScan, 'image/jpeg')).toEqual({
      ok: false,
      reason: 'ACTIVE_CONTENT',
    });
  });

  it('accepts a plain PDF', () => {
    expect(inspectAndSanitize(samplePdf(), 'application/pdf').ok).toBe(true);
  });

  it('rejects PDFs with active content, including hex-escaped and compressed names', () => {
    expect(
      inspectAndSanitize(
        samplePdf({ catalogExtra: '/OpenAction << /S /JavaScript /JS (x) >>' }),
        'application/pdf',
      ),
    ).toEqual({
      ok: false,
      reason: 'ACTIVE_CONTENT',
    });
    expect(
      inspectAndSanitize(
        samplePdf({ catalogExtra: '/OpenAction << /S /J#61vaScript >>' }),
        'application/pdf',
      ),
    ).toEqual({
      ok: false,
      reason: 'ACTIVE_CONTENT',
    });
    expect(
      inspectAndSanitize(samplePdf({ catalogExtra: '/Names << /EmbeddedFiles 9 0 R >>' }), 'application/pdf'),
    ).toEqual({
      ok: false,
      reason: 'ACTIVE_CONTENT',
    });
    expect(inspectAndSanitize(pdfWithCompressedJs(), 'application/pdf')).toEqual({
      ok: false,
      reason: 'ACTIVE_CONTENT',
    });
  });

  it('rejects PDF polyglots: data after %%EOF, HTML or ZIP inside', () => {
    expect(inspectAndSanitize(samplePdf({ trailer: 'PK\x03\x04payload' }), 'application/pdf')).toEqual({
      ok: false,
      reason: 'TRAILING_DATA',
    });
    expect(
      inspectAndSanitize(samplePdf({ catalogExtra: '% <html><script>alert(1)</script>' }), 'application/pdf'),
    ).toEqual({
      ok: false,
      reason: 'EMBEDDED_CONTENT',
    });
  });

  it('does not pattern-match binary (non-Flate) stream payloads', () => {
    // A raw image stream may contain any bytes; it must not cause a false positive.
    const binary = Buffer.from('\x00\x01/JS<html>\xff\xfe', 'latin1');
    expect(inspectAndSanitize(samplePdf({ stream: binary }), 'application/pdf').ok).toBe(true);
  });

  it('the EICAR fixture is not an allowed type (scanner covers it separately)', () => {
    expect(sniffContentType(eicar())).toBeNull();
  });
});
