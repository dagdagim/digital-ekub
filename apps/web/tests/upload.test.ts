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
  let putStatus: number;

  beforeEach(() => {
    seen = [];
    scans = ['PENDING', 'CLEAN'];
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
          });
        }
        return json(404, { code: 'NOT_FOUND', title: 'no route', status: 404 });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  const png = () => new File([new Uint8Array([1, 2, 3])], 'id.png', { type: 'image/png' });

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
      sizeBytes: 3,
      sha256: createHash('sha256')
        .update(Buffer.from([1, 2, 3]))
        .digest('hex'),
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
    const bad = [
      new File(['x'], 'a.gif', { type: 'image/gif' }),
      new File([], 'a.png', { type: 'image/png' }),
      new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' }),
    ];
    for (const f of bad) await expect(uploadFile(f, 'KYC_DOCUMENT')).rejects.toBeInstanceOf(UploadError);
    expect(seen).toHaveLength(0);
  });

  it('a refused upload or a rejected scan is an error', async () => {
    putStatus = 403;
    await expect(uploadFile(png(), 'KYC_DOCUMENT')).rejects.toThrow('did not complete');
    putStatus = 200;
    scans = ['REJECTED'];
    await expect(uploadFile(png(), 'KYC_DOCUMENT', undefined, { pollMs: 1 })).rejects.toThrow('not accepted');
  });

  it('sha256Hex matches node', async () => {
    const data = new TextEncoder().encode('ekub');
    expect(await sha256Hex(new Blob([data]))).toBe(createHash('sha256').update('ekub').digest('hex'));
  });
});
