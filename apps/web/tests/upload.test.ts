import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex, uploadFile, UploadError } from '@/lib/upload';

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('uploadFile', () => {
  let seen: Seen[];
  let scans: string[];
  let reason: string | null;
  let putStatus: number;

  beforeEach(() => {
    seen = [];
    scans = ['PENDING', 'CLEAN'];
    reason = null;
    putStatus = 200;
    vi.stubGlobal('document', { cookie: 'ekub_web_csrf=csrf-1' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const headers = Object.fromEntries(new Headers(init.headers).entries());
        seen.push({ url, method: init.method ?? 'GET', headers, body: init.body });
        if (url === '/bff/api/v1/files/upload-intents') {
          return json(201, {
            fileId: 'f1',
            uploadUrl: 'https://storage.test/q/f1?X-Amz-Signature=s',
            uploadHeaders: {
              'Content-Type': 'image/png',
              'Content-Length': '3',
              'x-amz-checksum-sha256': 'c',
            },
            expiresAt: '2026-12-18T10:00:00Z',
          });
        }
        if (url.startsWith('https://storage.test/')) return new Response(null, { status: putStatus });
        if (url === '/bff/api/v1/files/f1/finalize' || url === '/bff/api/v1/files/f1') {
          return json(url.endsWith('finalize') ? 202 : 200, {
            id: 'f1',
            scanStatus: scans.shift() ?? 'CLEAN',
            rejectReason: reason,
          });
        }
        return json(404, { code: 'NOT_FOUND', title: 'no route', status: 404 });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10];
  const png = () => new File([new Uint8Array(PNG)], 'id.png', { type: 'image/png' });
  const sent = () => JSON.parse(seen[0]!.body as string) as { contentType: string };

  it('hashes the file, uploads it straight to storage, waits for a clean scan', async () => {
    const steps: string[] = [];
    const f = await uploadFile(png(), 'KYC_DOCUMENT', (s) => steps.push(s), { pollMs: 1 });
    expect(f.id).toBe('f1');
    expect(steps).toEqual(['hashing', 'uploading', 'scanning', 'ready']);

    const intent = seen[0]!;
    expect(intent.method).toBe('POST');
    expect(JSON.parse(intent.body as string)).toEqual({
      purpose: 'KYC_DOCUMENT',
      contentType: 'image/png',
      sizeBytes: 8,
      sha256: createHash('sha256').update(Buffer.from(PNG)).digest('hex'),
    });

    const put = seen[1]!;
    expect(put.method).toBe('PUT');
    expect(put.url.startsWith('https://storage.test/')).toBe(true);
    expect(put.headers['x-amz-checksum-sha256']).toBe('c');
    expect(put.headers['content-length']).toBeUndefined();
    expect(put.headers['x-csrf-token'], 'no app secrets go to storage').toBeUndefined();
    expect(seen.map((s) => s.url).slice(2)).toEqual([
      '/bff/api/v1/files/f1/finalize',
      '/bff/api/v1/files/f1',
    ]);
  });

  it('refuses other file types and empty or large files before asking the API', async () => {
    const big = new Uint8Array(11 * 1024 * 1024);
    big.set(new TextEncoder().encode('%PDF-1.7'));
    const bad = [
      new File(['GIF89a'], 'a.gif', { type: 'image/gif' }),
      new File([], 'a.png', { type: 'image/png' }),
      new File([big], 'big.pdf', { type: 'application/pdf' }),
    ];
    for (const f of bad) await expect(uploadFile(f, 'KYC_DOCUMENT')).rejects.toBeInstanceOf(UploadError);
    await expect(
      uploadFile(new File(['....ftypheic'], 'IMG_1.HEIC', { type: '' }), 'KYC_DOCUMENT'),
    ).rejects.toThrow('HEIC');
    expect(seen).toHaveLength(0);
  });

  it('sends a file as what it really is: a JPEG named .png, or one with no type', async () => {
    for (const f of [
      new File([new Uint8Array(JPEG)], 'shot.png', { type: 'image/png' }),
      new File([new Uint8Array(JPEG)], 'receipt', { type: '' }),
    ]) {
      seen = [];
      scans = ['CLEAN'];
      await uploadFile(f, 'ATTESTATION_EVIDENCE', undefined, { pollMs: 1 });
      expect(sent().contentType).toBe('image/jpeg');
      expect((seen[1]!.body as Blob).type).toBe('image/jpeg');
    }
    seen = [];
    await uploadFile(
      new File(['%PDF-1.4 receipt'], 'receipt.pdf', { type: 'application/pdf' }),
      'ATTESTATION_EVIDENCE',
    );
    expect(sent().contentType).toBe('application/pdf');
  });

  it('a refused upload or a rejected scan is an error', async () => {
    putStatus = 403;
    await expect(uploadFile(png(), 'KYC_DOCUMENT')).rejects.toThrow('did not complete');
    putStatus = 200;
    scans = ['REJECTED'];
    await expect(uploadFile(png(), 'KYC_DOCUMENT', undefined, { pollMs: 1 })).rejects.toThrow('not accepted');
    // With the API's reason, it says what to send instead.
    scans = ['REJECTED'];
    reason = 'ACTIVE_CONTENT';
    await expect(uploadFile(png(), 'KYC_DOCUMENT', undefined, { pollMs: 1 })).rejects.toThrow(
      'Send a screenshot of the receipt',
    );
  });

  it('sha256Hex matches node', async () => {
    const data = new TextEncoder().encode('ekub');
    expect(await sha256Hex(new Blob([data]))).toBe(createHash('sha256').update('ekub').digest('hex'));
  });
});
