import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowedPath, proxy } from '@/lib/server/proxy';
import { csrfProblem } from '@/lib/server/session';
import { refreshTokens, resetRefreshState, type Tokens } from '@/lib/server/tokens';

const ORIGIN = 'http://admin.test';

function tokens(n: number): Tokens {
  return {
    accessToken: `access-${n}`,
    accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    refreshToken: `refresh-${n}`,
    refreshTokenExpiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
  };
}

function request(
  path: string,
  init: {
    method?: string;
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
    body?: string;
  } = {},
) {
  const cookie = Object.entries(init.cookies ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
  return new NextRequest(`${ORIGIN}/bff/${path}`, {
    method: init.method ?? 'GET',
    headers: { ...(cookie ? { cookie } : {}), ...(init.headers ?? {}) },
    body: init.body,
  });
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });

beforeEach(() => {
  process.env.API_URL = 'http://api.internal';
  process.env.ADMIN_COOKIE_SECURE = 'false';
  resetRefreshState();
});
afterEach(() => vi.restoreAllMocks());

describe('allowedPath', () => {
  it('allows only the staff API', () => {
    expect(allowedPath(['api', 'v1', 'admin', 'users'])).toBe('api/v1/admin/users');
    expect(allowedPath(['api', 'v1', 'admin', 'config', 'payouts.paused'])).toBe(
      'api/v1/admin/config/payouts.paused',
    );
    expect(allowedPath(['api', 'v1', 'groups'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin'])).toBeNull();
    expect(allowedPath(['health'])).toBeNull();
  });

  it('rejects traversal and encoded separators', () => {
    expect(allowedPath(['api', 'v1', 'admin', '..', '..', 'dev', 'x'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin', 'users%2F..'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin', 'a\\b'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin', ''])).toBeNull();
  });

  it('keeps the token endpoints away from the page', () => {
    expect(allowedPath(['api', 'v1', 'admin', 'auth', 'login'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin', 'auth', 'refresh'])).toBeNull();
    expect(allowedPath(['api', 'v1', 'admin', 'auth', 'step-up'])).toBe('api/v1/admin/auth/step-up');
  });
});

describe('csrfProblem', () => {
  const base = { cookies: { ekub_admin_csrf: 'tok' } };
  it('lets safe methods through', () => {
    expect(csrfProblem(request('x', { ...base, headers: { origin: 'http://evil.test' } }))).toBeNull();
  });
  it('requires same origin and the matching header', () => {
    const post = (headers: Record<string, string>) =>
      csrfProblem(request('x', { ...base, method: 'POST', headers }));
    expect(post({ origin: ORIGIN, 'x-csrf-token': 'tok' })).toBeNull();
    expect(post({ origin: 'http://evil.test', 'x-csrf-token': 'tok' })).toBe('cross-origin request');
    expect(post({ 'sec-fetch-site': 'cross-site', 'x-csrf-token': 'tok' })).toBe('cross-origin request');
    expect(post({ origin: ORIGIN })).toBe('missing or wrong CSRF token');
    expect(post({ origin: ORIGIN, 'x-csrf-token': 'other' })).toBe('missing or wrong CSRF token');
  });
});

describe('refreshTokens', () => {
  it('performs one refresh for parallel callers and remembers the result', async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return json(200, tokens(2));
    });
    const results = await Promise.all(
      [1, 2, 3].map(() => refreshTokens('refresh-1', {}, fetchImpl as never)),
    );
    expect(calls).toBe(1);
    expect(new Set(results.map((r) => r.accessToken))).toEqual(new Set(['access-2']));
    // A late request that still carries the old cookie must not present the used token again.
    await refreshTokens('refresh-1', {}, fetchImpl as never);
    expect(calls).toBe(1);
  });

  it('does not cache a failed refresh', async () => {
    const fetchImpl = vi.fn(async () => json(401, { code: 'SESSION_REVOKED' }));
    await expect(refreshTokens('refresh-x', {}, fetchImpl as never)).rejects.toThrow('refresh failed (401)');
    await expect(refreshTokens('refresh-x', {}, fetchImpl as never)).rejects.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('proxy', () => {
  const fresh = () => ({
    ekub_admin_at: 'access-1',
    ekub_admin_at_exp: String(Date.now() + 10 * 60_000),
    ekub_admin_rt: 'refresh-1',
    ekub_admin_csrf: 'tok',
  });

  it('forwards with the bearer token and passes the answer through', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
      json(200, { data: [], page: { nextCursor: null } }),
    );
    const res = await proxy(
      request('api/v1/admin/users?status=ACTIVE', { cookies: fresh() }),
      ['api', 'v1', 'admin', 'users'],
      fetchImpl as never,
    );
    expect(res.status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://api.internal/api/v1/admin/users?status=ACTIVE');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer access-1');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('forwards the idempotency key and body of a mutation', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => json(201, { id: 'r1' }));
    const res = await proxy(
      request('api/v1/admin/refunds', {
        method: 'POST',
        cookies: fresh(),
        headers: {
          origin: ORIGIN,
          'x-csrf-token': 'tok',
          'content-type': 'application/json',
          'idempotency-key': 'key-1234567890abcdef',
        },
        body: '{"amount":"10.00"}',
      }),
      ['api', 'v1', 'admin', 'refunds'],
      fetchImpl as never,
    );
    expect(res.status).toBe(201);
    const init = fetchImpl.mock.calls[0]![1];
    expect((init.headers as Record<string, string>)['idempotency-key']).toBe('key-1234567890abcdef');
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"amount":"10.00"}');
  });

  it('refuses a mutation without the CSRF header', async () => {
    const fetchImpl = vi.fn();
    const res = await proxy(
      request('api/v1/admin/refunds', {
        method: 'POST',
        cookies: fresh(),
        headers: { origin: ORIGIN },
        body: '{}',
      }),
      ['api', 'v1', 'admin', 'refunds'],
      fetchImpl as never,
    );
    expect(res.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refreshes an expired access token and stores the new pair', async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/auth/refresh') ? json(200, tokens(2)) : json(200, { ok: true }),
    );
    const cookies = { ...fresh(), ekub_admin_at_exp: String(Date.now() - 1000) };
    const res = await proxy(
      request('api/v1/admin/auth/me', { cookies }),
      ['api', 'v1', 'admin', 'auth', 'me'],
      fetchImpl as never,
    );
    expect(res.status).toBe(200);
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([
      'http://api.internal/api/v1/admin/auth/refresh',
      'http://api.internal/api/v1/admin/auth/me',
    ]);
    expect(res.cookies.get('ekub_admin_rt')?.value).toBe('refresh-2');
    expect(res.cookies.get('ekub_admin_at')?.value).toBe('access-2');
  });

  it('retries once after TOKEN_EXPIRED', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('/auth/refresh')) return json(200, tokens(2));
      return ++n === 1 ? json(401, { code: 'TOKEN_EXPIRED' }) : json(200, { ok: true });
    });
    const res = await proxy(
      request('api/v1/admin/auth/me', { cookies: fresh() }),
      ['api', 'v1', 'admin', 'auth', 'me'],
      fetchImpl as never,
    );
    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('ends the browser session when the refresh is refused', async () => {
    const fetchImpl = vi.fn(async () => json(401, { code: 'SESSION_REVOKED' }));
    const cookies = { ...fresh(), ekub_admin_at_exp: '0' };
    const res = await proxy(
      request('api/v1/admin/auth/me', { cookies }),
      ['api', 'v1', 'admin', 'auth', 'me'],
      fetchImpl as never,
    );
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe('SESSION_EXPIRED');
    expect(res.cookies.get('ekub_admin_rt')?.value).toBe('');
  });

  it('passes STEP_UP_REQUIRED through without ending the session', async () => {
    const fetchImpl = vi.fn(async () => json(401, { code: 'STEP_UP_REQUIRED' }));
    const res = await proxy(
      request('api/v1/admin/users/u1/suspend', {
        method: 'POST',
        cookies: fresh(),
        headers: { origin: ORIGIN, 'x-csrf-token': 'tok' },
        body: '{}',
      }),
      ['api', 'v1', 'admin', 'users', 'u1', 'suspend'],
      fetchImpl as never,
    );
    expect(res.status).toBe(401);
    expect(res.cookies.get('ekub_admin_rt')).toBeUndefined();
  });

  it('needs a session and an allowed path', async () => {
    const fetchImpl = vi.fn();
    expect(
      (await proxy(request('api/v1/admin/users'), ['api', 'v1', 'admin', 'users'], fetchImpl as never))
        .status,
    ).toBe(401);
    expect(
      (
        await proxy(
          request('api/v1/dev/x', { cookies: fresh() }),
          ['api', 'v1', 'dev', 'x'],
          fetchImpl as never,
        )
      ).status,
    ).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
