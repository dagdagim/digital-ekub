/**
 * The first SUPER_ADMIN, made at the admin portal's /setup page: needs the server's setup code,
 * works only while no active SUPER_ADMIN exists, and the new account can then sign in with the
 * password the person chose and the authenticator key shown to them once.
 */
import { randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';
import { createTestApp, resetRateLimits, TestApp } from '../helpers/test-app';

const CODE = `setup-${randomUUID()}`;
let t: TestApp;
/** SUPER_ADMIN grants other suites left active; switched off here and restored afterwards. */
let paused: string[] = [];
let created: string | null = null;

const setup = (body: Record<string, unknown>) => t.http.post('/api/v1/admin/auth/setup').send(body);

beforeAll(async () => {
  t = await createTestApp({ STAFF_SETUP_TOKEN: CODE });
  await resetRateLimits(t);
  const active = await t.prisma.userRole.findMany({
    where: { revokedAt: null, role: { key: 'SUPER_ADMIN' } },
    select: { id: true },
  });
  paused = active.map((r) => r.id);
  await t.prisma.userRole.updateMany({ where: { id: { in: paused } }, data: { revokedAt: new Date() } });
});

afterAll(async () => {
  if (created) {
    await t.prisma.userRole.updateMany({
      where: { userId: created, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  await t.prisma.userRole.updateMany({ where: { id: { in: paused } }, data: { revokedAt: null } });
  await resetRateLimits(t);
  await t.close();
});

describe('POST /admin/auth/setup', () => {
  const email = `owner-${randomUUID()}@test.local`;
  const password = 'a long password the owner chose';

  it('refuses a wrong setup code, and a short password', async () => {
    const wrong = await setup({ setupCode: `${CODE}x`, email, password }).expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    const short = await setup({ setupCode: CODE, email, password: 'too-short' }).expect(400);
    expect(short.body.code).toBe('VALIDATION_FAILED');
    expect(await t.prisma.user.findUnique({ where: { email } })).toBeNull();
  });

  it('creates the SUPER_ADMIN once; the person signs in with their password and authenticator', async () => {
    const res = await setup({ setupCode: CODE, email: email.toUpperCase(), password }).expect(201);
    expect(res.body.email).toBe(email);
    expect(res.body.totpUri).toMatch(/^otpauth:\/\/totp\//);
    expect(res.body.totpSecret).toMatch(/^[A-Z2-7]{32}$/);
    // Nothing secret goes to the logs.
    const logs = t.logs.join('\n');
    expect(logs).not.toContain(CODE);
    expect(logs).not.toContain(password);
    expect(logs).not.toContain(res.body.totpSecret);

    const user = await t.prisma.user.findUniqueOrThrow({
      where: { email },
      include: { roles: { include: { role: true } } },
    });
    created = user.id;
    expect(user.kind).toBe('STAFF');
    expect(user.roles.map((r) => r.role.key)).toEqual(['SUPER_ADMIN']);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.staff.setup', resourceId: user.id } }),
    ).toBe(1);

    const login = await t.http
      .post('/api/v1/admin/auth/login')
      .send({ email, password, totp: authenticator.generate(res.body.totpSecret) })
      .expect(200);
    expect(login.body.accessToken).toBeTruthy();
  });

  it('is closed once a SUPER_ADMIN exists', async () => {
    const res = await setup({ setupCode: CODE, email: `two-${randomUUID()}@test.local`, password }).expect(
      409,
    );
    expect(res.body.code).toBe('STAFF_SETUP_CLOSED');
  });

  it('is rate limited by address', async () => {
    await resetRateLimits(t);
    for (let i = 0; i < 5; i++) await setup({ setupCode: 'nope', email, password });
    const res = await setup({ setupCode: 'nope', email, password }).expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
  });
});
