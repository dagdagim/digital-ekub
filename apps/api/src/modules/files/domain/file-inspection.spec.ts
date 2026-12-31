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

  it('rejects a PNG with a broken CRC; data after IEND is left behind, never stored', () => {
    const corrupt = samplePng();
    corrupt[20] = corrupt[20]! ^ 0xff;
    expect(inspectAndSanitize(corrupt, 'image/png')).toEqual({ ok: false, reason: 'MALFORMED' });
    const polyglot = Buffer.concat([samplePng(), Buffer.from('PK\x03\x04zip payload', 'latin1')]);
    const r = inspectAndSanitize(polyglot, 'image/png');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sanitized.toString('latin1')).not.toContain('zip payload');
      expect(r.sanitized.subarray(-8, -4).toString('latin1')).toBe('IEND');
    }
  });

  it('accepts a clean JPEG and drops EXIF (location data)', () => {
    const r = inspectAndSanitize(sampleJpeg({ exif: 'GPS 9.03N' }), 'image/jpeg');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sanitized.toString('latin1')).not.toContain('Exif');
      expect(r.sanitized.toString('latin1')).toContain('JFIF');
    }
  });

  it('keeps a phone JPEG with data after the picture, without that data', () => {
    // Samsung's trailer, or a second image for HDR or depth, follows the end-of-image marker.
    const samsung = Buffer.concat([
      sampleJpeg(),
      Buffer.from('Image_UTC_Data1798718850000SEFHxxxxSEFT', 'latin1'),
    ]);
    const second = Buffer.concat([sampleJpeg(), sampleJpeg()]);
    for (const phone of [samsung, second]) {
      const r = inspectAndSanitize(phone, 'image/jpeg');
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.sanitized.toString('latin1')).not.toContain('SEFT');
        expect(r.sanitized.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
        expect(r.sanitized.indexOf(Buffer.from([0xff, 0xd8]), 2)).toBe(-1);
      }
    }
  });

  it('reads a picture as what it is, whatever it was called; a PDF never passes as a picture', () => {
    const r = inspectAndSanitize(sampleJpeg(), 'image/png');
    expect(r.ok && r.contentType).toBe('image/jpeg');
    expect(inspectAndSanitize(samplePng(), 'image/jpeg')).toMatchObject({
      ok: true,
      contentType: 'image/png',
    });
    expect(inspectAndSanitize(samplePdf(), 'image/png')).toEqual({ ok: false, reason: 'TYPE_MISMATCH' });
    expect(inspectAndSanitize(sampleJpeg(), 'application/pdf')).toEqual({
      ok: false,
      reason: 'TYPE_MISMATCH',
    });
  });

  it('rejects JPEG polyglots: what follows the picture is dropped, script markers refused', () => {
    const trailing = Buffer.concat([sampleJpeg(), Buffer.from('<?php system($_GET[1]);', 'latin1')]);
    const r = inspectAndSanitize(trailing, 'image/jpeg');
    expect(r.ok && r.sanitized.toString('latin1')).not.toContain('<?php');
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
