import { AppError } from '../errors/app-error';

/** Weak ETag derived from a row's optimistic-lock `version` column. */
export function etagOf(version: number): string {
  return `W/"${version}"`;
}

/**
 * Parses `If-Match` into the version it names. Missing header → 428 so clients cannot
 * silently overwrite concurrent changes; a malformed value can never match → 412.
 */
export function requireIfMatch(header: string | undefined): number {
  if (!header) throw new AppError('PRECONDITION_REQUIRED');
  const m = /^(?:W\/)?"(\d{1,9})"$/.exec(header.trim());
  if (!m) throw new AppError('PRECONDITION_FAILED');
  return Number(m[1]);
}

export function assertVersion(expected: number, actual: number): void {
  if (expected !== actual) throw new AppError('PRECONDITION_FAILED', undefined, { etag: etagOf(actual) });
}
