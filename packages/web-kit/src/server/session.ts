import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { BffConfig } from './config';
import type { Tokens } from './tokens';

export type CookieJar = Pick<NextResponse['cookies'], 'set'>;

export const cookieBase = (cfg: Pick<BffConfig, 'secure'>) => ({
  httpOnly: true,
  secure: cfg.secure(),
  sameSite: 'strict' as const,
  path: '/',
});

/** Stores a token pair as httpOnly cookies; the browser never sees either token. */
export function setSessionCookies(cfg: BffConfig, jar: CookieJar, tokens: Tokens): void {
  const names = cfg.names();
  const base = () => cookieBase(cfg);
  const refreshExpires = new Date(tokens.refreshTokenExpiresAt);
  jar.set(names.refresh, tokens.refreshToken, { ...base(), expires: refreshExpires });
  jar.set(names.access, tokens.accessToken, { ...base(), expires: new Date(tokens.accessTokenExpiresAt) });
  jar.set(names.accessExpiry, String(new Date(tokens.accessTokenExpiresAt).getTime()), {
    ...base(),
    expires: refreshExpires,
  });
}

/** A fresh double-submit CSRF token, readable by the page script (not httpOnly). */
export function setCsrfCookie(cfg: BffConfig, jar: CookieJar): string {
  const token = randomBytes(24).toString('base64url');
  jar.set(cfg.names().csrf, token, { ...cookieBase(cfg), httpOnly: false });
  return token;
}

export function clearSessionCookies(cfg: BffConfig, jar: CookieJar): void {
  for (const name of Object.values(cfg.names())) jar.set(name, '', { ...cookieBase(cfg), maxAge: 0 });
}

export interface SessionCookies {
  access: string | null;
  accessExpiresAt: number;
  refresh: string | null;
  csrf: string | null;
}

export function readSession(cfg: BffConfig, req: Pick<NextRequest, 'cookies'>): SessionCookies {
  const names = cfg.names();
  return {
    access: req.cookies.get(names.access)?.value || null,
    accessExpiresAt: Number(req.cookies.get(names.accessExpiry)?.value ?? 0) || 0,
    refresh: req.cookies.get(names.refresh)?.value || null,
    csrf: req.cookies.get(names.csrf)?.value || null,
  };
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * State-changing requests must come from our own origin (Origin or Sec-Fetch-Site) and echo the
 * CSRF cookie in the `x-csrf-token` header. SameSite=Strict cookies are the first line; this is
 * the second (docs/10 §2, web BFF).
 */
export function csrfProblem(
  cfg: BffConfig,
  req: Pick<NextRequest, 'method' | 'headers' | 'cookies'> & { nextUrl: { origin: string } },
): string | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return null;
  const origin = req.headers.get('origin');
  const site = req.headers.get('sec-fetch-site');
  if (origin ? origin !== req.nextUrl.origin : site !== null && site !== 'same-origin') {
    return 'cross-origin request';
  }
  const cookie = req.cookies.get(cfg.names().csrf)?.value;
  const header = req.headers.get('x-csrf-token');
  if (!cookie || !header || !safeEqual(cookie, header)) return 'missing or wrong CSRF token';
  return null;
}

/** Client IP and agent for the API's rate limits and audit records. */
export function forwardedHeaders(req: Pick<NextRequest, 'headers'>): Record<string, string> {
  const out: Record<string, string> = {};
  const xff = req.headers.get('x-forwarded-for');
  const ip = req.headers.get('x-real-ip');
  if (xff) out['x-forwarded-for'] = xff;
  else if (ip) out['x-forwarded-for'] = ip;
  const ua = req.headers.get('user-agent');
  if (ua) out['user-agent'] = ua.slice(0, 512);
  const rid = req.headers.get('x-request-id');
  if (rid && /^[A-Za-z0-9-]{8,64}$/.test(rid)) out['x-request-id'] = rid;
  return out;
}
