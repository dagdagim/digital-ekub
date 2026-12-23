import { NextResponse, type NextRequest } from 'next/server';
import type { BffConfig } from './config';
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESPONSE_HEADERS = [
  'content-type',
  'etag',
  'retry-after',
  'location',
  'content-disposition',
  'x-request-id',
];
/** The API kills the session on these; the page sends the user back to sign in. */
export const SESSION_ENDED = new Set([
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
 * Normalises the proxied path and applies the app's allow-list. Rejects traversal, empty and
 * encoded segments (an encoded slash could otherwise smuggle a path past the allow-list).
 */
export function allowedPath(cfg: Pick<BffConfig, 'allow'>, segments: string[]): string | null {
  if (segments.some((s) => s === '' || s === '.' || s === '..' || /[\\/%]/.test(s))) return null;
  const path = segments.join('/');
  if (!/^api\/v1\/[A-Za-z0-9._~:@!$&'()*+,;=/-]+$/.test(path)) return null;
  return cfg.allow(path) ? path : null;
}

async function code(res: Response): Promise<string | null> {
  try {
    const body = (await res.clone().json()) as { code?: unknown };
    return typeof body.code === 'string' ? body.code : null;
  } catch {
    return null;
  }
}

export async function proxy(
  cfg: BffConfig,
  req: NextRequest,
  segments: string[],
  fetchImpl: typeof fetch = fetch,
) {
  const path = allowedPath(cfg, segments);
  if (!path) return problem(404, 'NOT_FOUND', 'Not found');
  const csrf = csrfProblem(cfg, req);
  if (csrf) return problem(403, 'CSRF_REJECTED', csrf);

  const session = readSession(cfg, req);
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
    issued = await refreshTokens(cfg, session.refresh, forwarded, fetchImpl);
    return issued.accessToken;
  };

  const send = (token: string) => {
    const headers: Record<string, string> = { ...forwarded, authorization: `Bearer ${token}` };
    for (const h of REQUEST_HEADERS) {
      const v = req.headers.get(h);
      if (v) headers[h] = v;
    }
    // A customer acting for a relative (the API checks the relationship on every request).
    const onBehalfOf = req.headers.get('x-on-behalf-of');
    if (onBehalfOf && UUID.test(onBehalfOf)) headers['x-on-behalf-of'] = onBehalfOf;
    return fetchImpl(`${cfg.apiUrl()}/${path}${req.nextUrl.search}`, {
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
      clearSessionCookies(cfg, out.cookies);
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
  if (issued) setSessionCookies(cfg, out.cookies, issued);
  // The CSRF cookie lives for the browser session; reissue it when a returning browser lacks one.
  if (!session.csrf) setCsrfCookie(cfg, out.cookies);
  if (failure && SESSION_ENDED.has(failure)) clearSessionCookies(cfg, out.cookies);
  return out;
}
