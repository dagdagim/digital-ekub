import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/**
 * A short-lived link to one encrypted file for one staff member. The API decrypts the file only
 * for a request that carries a valid token and comes from that same staff member, so a link that
 * leaks (browser history, a screenshot of the address bar) is useless to anyone else and dies
 * within a minute.
 */
export interface ViewClaims {
  /** File id. */
  f: string;
  /** Staff user id the link was issued to. */
  s: string;
  /** Expiry, epoch seconds. */
  e: number;
  /** Download file name. */
  n: string;
}

/** A key of its own, derived from the field key, so a token can never pass as a ciphertext. */
export function viewTokenKey(fieldKey: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', fieldKey, Buffer.alloc(0), 'digital-ekub/file-view-token/v1', 32));
}

const mac = (key: Buffer, body: string) => createHmac('sha256', key).update(body).digest('base64url');

export function signViewToken(key: Buffer, claims: ViewClaims): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${mac(key, body)}`;
}

/** The claims when the token is genuine and unexpired; null otherwise. */
export function readViewToken(key: Buffer, token: string, nowSeconds: number): ViewClaims | null {
  const dot = token.indexOf('.');
  if (dot <= 0 || token.length > 2048) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(mac(key, body));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let claims: ViewClaims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ViewClaims;
  } catch {
    return null;
  }
  if (
    typeof claims.f !== 'string' ||
    typeof claims.s !== 'string' ||
    typeof claims.n !== 'string' ||
    typeof claims.e !== 'number' ||
    claims.e < nowSeconds
  ) {
    return null;
  }
  return claims;
}
