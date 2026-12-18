import { describe, expect, it } from 'vitest';
import { startSession } from '../src/server/auth';
import { defineBff } from '../src/server/config';

const cfg = defineBff({
  app: 'web',
  secureEnv: 'WEB_COOKIE_SECURE',
  refreshPath: '/api/v1/auth/refresh',
  allow: () => true,
});

const TOKENS = {
  accessToken: 'access-1',
  accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  refreshToken: 'refresh-1',
  refreshTokenExpiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('startSession', () => {
  // Sign-in answers 200; registration answers 201 Created. Both carry tokens.
  it.each([200, 201])('keeps tokens of a %i answer in cookies, out of the page', async (status) => {
    const out = await startSession(cfg, json(status, { tokens: TOKENS, user: { id: 'u1' } }));
    expect(out.status).toBe(200);
    const body = await out.text();
    expect(body).not.toContain('access-1');
    expect(body).not.toContain('refresh-1');
    expect(JSON.parse(body)).toEqual({ ok: true, user: { id: 'u1' } });
    const names = out.cookies.getAll().map((c) => c.name);
    expect(names.some((n) => n.endsWith('ekub_web_rt'))).toBe(true);
    expect(names.some((n) => n.endsWith('ekub_web_csrf'))).toBe(true);
  });

  it('relays a 202 challenge without starting a session', async () => {
    const out = await startSession(cfg, json(202, { challengeId: 'c1', reason: 'NEW_DEVICE' }));
    expect(out.status).toBe(202);
    expect(await out.json()).toEqual({ challengeId: 'c1', reason: 'NEW_DEVICE' });
    expect(out.cookies.getAll()).toHaveLength(0);
  });

  it('relays a problem', async () => {
    const out = await startSession(cfg, json(401, { code: 'INVALID_CREDENTIALS' }));
    expect(out.status).toBe(401);
    expect(out.cookies.getAll()).toHaveLength(0);
  });

  it('never passes on a token it cannot use', async () => {
    const out = await startSession(cfg, json(200, { session: { refreshToken: 'refresh-9' } }));
    expect(out.status).toBe(502);
    expect(await out.text()).not.toContain('refresh-9');
  });
});
