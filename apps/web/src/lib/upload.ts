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
/** What the file really is, from its first bytes: names and browsers' guesses can be wrong. */
export async function sniffType(file: Blob): Promise<(typeof UPLOAD_TYPES)[number] | null> {
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...b.subarray(0, 5)) === '%PDF-') return 'application/pdf';
  return null;
}

/** Why the API refused a file (FileResponse.rejectReason), as what to do next. */
const REJECTED: Record<string, string> = {
  TYPE_MISMATCH: msg('We could not open this file. Send a screenshot (JPG or PNG) or the PDF receipt.'),
  MALFORMED: msg('We could not read this picture. Take a new screenshot and send that.'),
  TRAILING_DATA: msg('We could not read this file. Save the receipt again, or send a screenshot of it.'),
  ACTIVE_CONTENT: msg(
    'This file has scripts or forms inside it. Send a screenshot of the receipt, or save it again as a plain PDF.',
  ),
  EMBEDDED_CONTENT: msg(
    'This file has other files hidden inside it. Send a screenshot of the receipt, or save it again as a plain PDF.',
  ),
  SIZE_MISMATCH: msg('The file did not arrive whole. Please try again.'),
  HASH_MISMATCH: msg('The file did not arrive whole. Please try again.'),
  TOO_LARGE: msg('The file must be smaller than 10 MB.'),
  MALWARE: msg('This file looks unsafe, so it was deleted. Send a screenshot of the receipt instead.'),
};

export async function uploadFile(
  file: File,
  purpose: UploadPurpose,
  onStep: (step: UploadStep) => void = () => {},
  opts: { pollMs?: number; timeoutMs?: number } = {},
): Promise<UploadedFile> {
  // Read as what it is: a JPEG saved as .png, or a file the browser could not name, still goes.
  const type = await sniffType(file);
  if (!type) {
    throw new UploadError(
      /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)
        ? msg('iPhone photos (HEIC) cannot be read here. Take a screenshot of it and send that.')
        : msg('Send a JPG, PNG or PDF file. A screenshot works best.'),
    );
  }
  if (file.size === 0 || file.size > UPLOAD_MAX_BYTES) {
    throw new UploadError(msg('The file must be smaller than 10 MB.'));
  }
  onStep('hashing');
  const sha256 = await sha256Hex(file);
  const intent = await call<UploadIntent>('POST', '/api/v1/files/upload-intents', {
    body: { purpose, contentType: type, sizeBytes: file.size, sha256 },
  });

  onStep('uploading');
  // Browsers set Content-Length themselves (and refuse to have it set).
  const headers = Object.fromEntries(
    Object.entries(intent.uploadHeaders).filter(([k]) => k.toLowerCase() !== 'content-length'),
  );
  // The body goes as the type it was signed for, whatever the browser thought the file was.
  const body = file.type === type ? file : new Blob([file], { type });
  const put = await fetch(intent.uploadUrl, { method: 'PUT', headers, body, credentials: 'omit' });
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
    throw new UploadError(
      REJECTED[current.rejectReason ?? ''] ?? msg('This file was not accepted. Try another file.'),
    );
  onStep('ready');
  return current;
}
