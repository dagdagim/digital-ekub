import { NextResponse, type NextRequest } from 'next/server';
import type { BffConfig } from './config';
import { problem } from './proxy';
import {
  clearSessionCookies,
  csrfProblem,
  forwardedHeaders,
  readSession,
  setCsrfCookie,
  setSessionCookies,
} from './session';
import { refreshTokens, type Tokens } from './tokens';

/** Sign-in forms post from our own page; anything else is a cross-site attempt. */
export function sameOrigin(req: NextRequest): boolean {
  return req.headers.get('origin') === req.nextUrl.origin;
}

export async function readJson<T>(req: NextRequest): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

/** POST to an unauthenticated API endpoint (sign-in steps) with the client's forwarded headers. */
export async function postToApi(
  cfg: BffConfig,
  req: NextRequest,
  path: string,
  body: unknown,
): Promise<Response> {
  return fetch(`${cfg.apiUrl()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...forwardedHeaders(req) },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
}

/** Relays an API answer (usually a problem) to the page unchanged. */
export async function relay(res: Response): Promise<NextResponse> {
  return new NextResponse(res.status === 204 ? null : await res.arrayBuffer(), {
    status: res.status,
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/problem+json',
      'cache-control': 'no-store',
    },
  });
}

function tokensOf(data: unknown): Tokens | null {
  const d = data as { tokens?: Tokens; accessToken?: string } | null;
  if (d?.tokens?.accessToken) return d.tokens;
  if (d?.accessToken) return d as Tokens;
  return null;
}

/**
 * Starts a session from an API answer that carries tokens (`{ tokens, user }` or a bare token
 * pair): the tokens go to httpOnly cookies and only the rest of the answer reaches the page.
 * A problem, or a success without tokens (a 202 challenge), is relayed; a body that carries
 * tokens never reaches the page, whatever its status (sign-in is 200, registration 201).
 */
export async function startSession(cfg: BffConfig, res: Response): Promise<NextResponse> {
  if (!res.ok || res.status === 204) return relay(res);
  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    return problem(502, 'UPSTREAM_INVALID', 'Unexpected answer from the API');
  }
  const tokens = tokensOf(data);
  if (!tokens) {
    if (/"(access|refresh)Token"/.test(JSON.stringify(data))) {
      return problem(502, 'UPSTREAM_INVALID', 'Unexpected answer from the API');
    }
    return NextResponse.json(data, { status: res.status, headers: { 'cache-control': 'no-store' } });
  }
  const { tokens: _omit, ...rest } = data;
  const visible = 'accessToken' in data ? {} : rest;
  const out = NextResponse.json({ ok: true, ...visible }, { headers: { 'cache-control': 'no-store' } });
  setSessionCookies(cfg, out.cookies, tokens);
  setCsrfCookie(cfg, out.cookies);
  return out;
}

/** Ends the API session (best effort) and always clears the cookies. */
export async function endSession(
  cfg: BffConfig,
  req: NextRequest,
  logoutPath: string,
): Promise<NextResponse> {
  const csrf = csrfProblem(cfg, req);
  if (csrf) return problem(403, 'CSRF_REJECTED', csrf);
  const session = readSession(cfg, req);
  const forwarded = forwardedHeaders(req);
  try {
    let token = session.access && session.accessExpiresAt > Date.now() + 5_000 ? session.access : null;
    if (!token && session.refresh) token = (await refreshTokens(cfg, session.refresh, forwarded)).accessToken;
    if (token) {
      await fetch(`${cfg.apiUrl()}${logoutPath}`, {
        method: 'POST',
        headers: { ...forwarded, authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
    }
  } catch {
    // The session may already be gone; the cookies are cleared either way.
  }
  const out = new NextResponse(null, { status: 204 });
  clearSessionCookies(cfg, out.cookies);
  return out;
}
