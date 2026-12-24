import { call } from '@digital-ekub/web-kit/client';
import type { Data } from './api';
import { msg } from '@/i18n/translate';

/** What the API accepts (UploadIntentDto); the API checks again. */
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

export type UploadPurpose = 'KYC_DOCUMENT' | 'DISPUTE_EVIDENCE' | 'ATTESTATION_EVIDENCE' | 'SIGNATURE';
export type UploadedFile = Data<'/api/v1/files/{id}'>;
export type UploadStep = 'hashing' | 'uploading' | 'scanning' | 'ready';

export class UploadError extends Error {}

interface UploadIntent {
  fileId: string;
  uploadUrl: string;
  uploadHeaders: Record<string, string>;
}

/** Lower-case hex SHA-256 of the file, which the storage checks on upload. */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Uploads a file the way docs/10 §5 describes: the API hands out a short-lived pre-signed PUT
 * for exactly this size, type and SHA-256; the browser sends the bytes straight to the
 * quarantine bucket (never through the web server); the API then scans the file and releases
 * it. Resolves once the scan is CLEAN; a rejected or failed scan throws.
 */
export async function uploadFile(
  file: File,
  purpose: UploadPurpose,
  onStep: (step: UploadStep) => void = () => {},
  opts: { pollMs?: number; timeoutMs?: number } = {},
): Promise<UploadedFile> {
  if (!(UPLOAD_TYPES as readonly string[]).includes(file.type)) {
    throw new UploadError(msg('Use a JPEG, PNG or PDF file.'));
  }
  if (file.size === 0 || file.size > UPLOAD_MAX_BYTES) {
    throw new UploadError(msg('The file must be smaller than 10 MB.'));
  }
  onStep('hashing');
  const sha256 = await sha256Hex(file);
  const intent = await call<UploadIntent>('POST', '/api/v1/files/upload-intents', {
    body: { purpose, contentType: file.type, sizeBytes: file.size, sha256 },
  });

  onStep('uploading');
  // Browsers set Content-Length themselves (and refuse to have it set).
  const headers = Object.fromEntries(
    Object.entries(intent.uploadHeaders).filter(([k]) => k.toLowerCase() !== 'content-length'),
  );
  const put = await fetch(intent.uploadUrl, { method: 'PUT', headers, body: file, credentials: 'omit' });
  if (!put.ok) throw new UploadError(msg('The upload did not complete. Please try again.'));

  onStep('scanning');
  let current = await call<UploadedFile>('POST', `/api/v1/files/${intent.fileId}/finalize`);
  const deadline = Date.now() + (opts.timeoutMs ?? 60_000);
  while (current.scanStatus === 'PENDING') {
    if (Date.now() > deadline)
      throw new UploadError(msg('The file check is taking long. Please try again later.'));
    await new Promise((r) => setTimeout(r, opts.pollMs ?? 1000));
    current = await call<UploadedFile>('GET', `/api/v1/files/${intent.fileId}`);
  }
  if (current.scanStatus !== 'CLEAN')
    throw new UploadError(msg('This file was not accepted. Try another file.'));
  onStep('ready');
  return current;
}
