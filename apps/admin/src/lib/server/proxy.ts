import { NextResponse, type NextRequest } from 'next/server';
import { apiUrl } from './config';
import {
  clearSessionCookies,
  csrfProblem,
  forwardedHeaders,
  readSession,
  setCsrfCookie,
  setSessionCookies,
} from './session';
import { RefreshFailed, refreshTokens, type Tokens } from './tokens';

const MAX_BODY_BYTES = 1_000_000;
/** Refresh a little before expiry so a request never races the token's last seconds. */
const EARLY_REFRESH_MS = 20_000;

const REQUEST_HEADERS = ['content-type', 'accept', 'idempotency-key', 'if-match', 'accept-language'];
const RESPONSE_HEADERS = [
  'content-type',
  'etag',
  'retry-after',
  'location',
  'content-disposition',
  'x-request-id',
];
/** The API kills the session on these; the portal sends the user back to sign in. */
const SESSION_ENDED = new Set([
  'UNAUTHENTICATED',
  'SESSION_REVOKED',
  'REFRESH_TOKEN_INVALID',
  'SESSION_EXPIRED',
]);

export function problem(status: number, code: string, title: string): NextResponse {
  return NextResponse.json(
    { type: 'about:blank', title, status, code },
    { status, headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' } },
  );
}

/**
 * Only the staff API is reachable through the BFF, and never the token endpoints (the BFF calls
 * those itself). Rejects traversal and encoded separators.
 */
export function allowedPath(segments: string[]): string | null {
  if (segments.some((s) => s === '' || s === '.' || s === '..' || /[\\/%]/.test(s))) return null;
  const path = segments.join('/');
  if (!/^api\/v1\/admin\/[A-Za-z0-9._~:@!$&'()*+,;=/-]+$/.test(path)) return null;
  if (/^api\/v1\/admin\/auth\/(login|refresh)$/.test(path)) return null;
  return path;
}

async function code(res: Response): Promise<string | null> {
  try {
    const body = (await res.clone().json()) as { code?: unknown };
    return typeof body.code === 'string' ? body.code : null;
  } catch {
    return null;
  }
}

export async function proxy(req: NextRequest, segments: string[], fetchImpl: typeof fetch = fetch) {
  const path = allowedPath(segments);
  if (!path) return problem(404, 'NOT_FOUND', 'Not found');
  const csrf = csrfProblem(req);
  if (csrf) return problem(403, 'CSRF_REJECTED', csrf);

  const session = readSession(req);
  if (!session.refresh && !session.access) return problem(401, 'UNAUTHENTICATED', 'Sign in required');
  const forwarded = forwardedHeaders(req);

  let body: ArrayBuffer | undefined;
  if (!['GET', 'HEAD'].includes(req.method)) {
    body = await req.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) return problem(413, 'PAYLOAD_TOO_LARGE', 'Request too large');
  }

  let issued: Tokens | null = null;
  const refresh = async (): Promise<string> => {
    if (!session.refresh) throw new RefreshFailed(401);
    issued = await refreshTokens(session.refresh, forwarded, fetchImpl);
    return issued.accessToken;
  };

  const send = (token: string) => {
    const headers: Record<string, string> = { ...forwarded, authorization: `Bearer ${token}` };
    for (const h of REQUEST_HEADERS) {
      const v = req.headers.get(h);
      if (v) headers[h] = v;
    }
    return fetchImpl(`${apiUrl()}/${path}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
    });
  };

  let res: Response;
  try {
    const fresh = session.access && session.accessExpiresAt > Date.now() + EARLY_REFRESH_MS;
    res = await send(fresh ? session.access! : await refresh());
    if (res.status === 401 && !issued && (await code(res)) === 'TOKEN_EXPIRED')
      res = await send(await refresh());
  } catch (err) {
    if (err instanceof RefreshFailed) {
      const out = problem(401, 'SESSION_EXPIRED', 'Your session ended. Sign in again.');
      clearSessionCookies(out.cookies);
      return out;
    }
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The API is not reachable');
  }

  const failure = res.status === 401 ? await code(res) : null;
  const headers = new Headers({ 'cache-control': 'no-store' });
  for (const h of RESPONSE_HEADERS) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  const out = new NextResponse(res.status === 204 ? null : await res.arrayBuffer(), {
    status: res.status,
    headers,
  });
  if (issued) setSessionCookies(out.cookies, issued);
  // The CSRF cookie lives for the browser session; reissue it when a returning browser lacks one.
  if (!session.csrf) setCsrfCookie(out.cookies);
  if (failure && SESSION_ENDED.has(failure)) clearSessionCookies(out.cookies);
  return out;
}
