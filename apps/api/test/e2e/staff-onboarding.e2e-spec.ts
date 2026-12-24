/**
 * New staff members. Self sign-up makes an account that cannot sign in or see anything until a
 * Super administrator approves it with a working role. An invitation link makes a working account
 * at once. Neither can make a Super administrator, and approving staff gives the Super
 * administrator no KYC powers.
 */
import { randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';
import { bearer, createStaff, createTestApp, resetRateLimits, StaffUser, TestApp } from '../helpers/test-app';

let t: TestApp;
let admin: StaffUser;
const made: string[] = [];

/** A code from another 30-second step, so two sign-ins in one test do not reuse a code. */
const totpAt = (secret: string, steps: number) =>
  authenticator.clone({ epoch: Date.now() + steps * 30_000 }).generate(secret);

const password = 'a long password the person chose';
const newEmail = (tag: string) => `${tag}-${randomUUID()}@test.local`;
const login = (email: string, totp: string, pw = password) =>
  t.http.post('/api/v1/admin/auth/login').send({ email, password: pw, totp });
const asAdmin = (token = admin.accessToken) => ({ ...bearer(token) });

beforeAll(async () => {
  t = await createTestApp();
  await resetRateLimits(t);
  admin = await createStaff(t, 'SUPER_ADMIN');
  made.push(admin.userId);
});

afterAll(async () => {
  const users = await t.prisma.user.findMany({
    where: {
      OR: [
        { id: { in: made } },
        { email: { endsWith: '@test.local' }, kind: 'STAFF', status: 'PENDING_VERIFICATION' },
      ],
    },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await t.prisma.userRole.updateMany({
    where: { userId: { in: ids }, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  // Waiting sign-ups count towards a shared cap: close the ones left here.
  await t.prisma.user.updateMany({
    where: { id: { in: ids }, status: 'PENDING_VERIFICATION' },
    data: { status: 'DELETED' },
  });
  await resetRateLimits(t);
  await t.close();
});

describe('self sign-up', () => {
  it('makes an inactive account that cannot sign in until approved', async () => {
    const email = newEmail('signup');
    const res = await t.http
      .post('/api/v1/admin/auth/signup')
      .send({ email: email.toUpperCase(), password })
      .expect(201);
    expect(res.body.email).toBe(email);
    expect(res.body.totpSecret).toMatch(/^[A-Z2-7]{32}$/);
    const logs = t.logs.join('\n');
    expect(logs).not.toContain(password);
    expect(logs).not.toContain(res.body.totpSecret);

    const user = await t.prisma.user.findUniqueOrThrow({ where: { email }, include: { roles: true } });
    made.push(user.id);
    expect(user.status).toBe('PENDING_VERIFICATION');
    expect(user.roles).toHaveLength(0);

    // Right password and code: still no session, only the "waiting" answer.
    const waiting = await login(email, totpAt(res.body.totpSecret, -1)).expect(403);
    expect(waiting.body.code).toBe('STAFF_PENDING_APPROVAL');
    expect(waiting.body.accessToken).toBeUndefined();
    // A wrong password learns nothing about the waiting state.
    const wrong = await login(email, totpAt(res.body.totpSecret, 0), 'not the right password').expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('the Super administrator approves it with a working role; KYC stays with that role', async () => {
    await resetRateLimits(t);
    const email = newEmail('officer');
    const res = await t.http.post('/api/v1/admin/auth/signup').send({ email, password }).expect(201);
    const list = await t.http.get('/api/v1/admin/staff/signups').set(asAdmin()).expect(200);
    const row = list.body.items.find((i: { email: string }) => i.email === email);
    expect(row).toBeTruthy();
    made.push(row.id);

    const superAdmin = await t.http
      .post(`/api/v1/admin/staff/signups/${row.id}/approve`)
      .set(asAdmin())
      .send({ roleKey: 'SUPER_ADMIN' })
      .expect(400);
    expect(superAdmin.body.code).toBe('VALIDATION_FAILED');

    const ok = await t.http
      .post(`/api/v1/admin/staff/signups/${row.id}/approve`)
      .set(asAdmin())
      .send({ roleKey: 'COMPLIANCE_OFFICER' })
      .expect(200);
    expect(ok.body).toMatchObject({ email, roleKey: 'COMPLIANCE_OFFICER', roleName: expect.any(String) });
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.staff.signup_approve', resourceId: row.id } }),
    ).toBe(1);
    await t.http
      .post(`/api/v1/admin/staff/signups/${row.id}/approve`)
      .set(asAdmin())
      .send({ roleKey: 'AUDITOR' })
      .expect(409);

    const session = await login(email, totpAt(res.body.totpSecret, 0)).expect(200);
    const me = await t.http.get('/api/v1/admin/auth/me').set(bearer(session.body.accessToken)).expect(200);
    expect(me.body.permissions).toEqual(expect.arrayContaining(['kyc:decide', 'kyc:view_documents']));
    expect(me.body.permissions).not.toContain('staff:manage');

    // The Super administrator who approved staff still cannot decide KYC or see ID photos.
    const adminMe = await t.http.get('/api/v1/admin/auth/me').set(asAdmin()).expect(200);
    expect(adminMe.body.permissions).toContain('staff:manage');
    expect(adminMe.body.permissions).not.toContain('kyc:decide');
    expect(adminMe.body.permissions).not.toContain('kyc:view_documents');

    // And the new officer cannot approve staff.
    await t.http.get('/api/v1/admin/staff/signups').set(bearer(session.body.accessToken)).expect(403);
  });

  it('a rejected sign-up is closed and its email can be used again', async () => {
    await resetRateLimits(t);
    const email = newEmail('reject');
    await t.http.post('/api/v1/admin/auth/signup').send({ email, password }).expect(201);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email } });
    made.push(user.id);
    await t.http.post(`/api/v1/admin/staff/signups/${user.id}/reject`).set(asAdmin()).expect(200);
    const closed = await t.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { credential: true },
    });
    expect(closed.status).toBe('DELETED');
    expect(closed.email).toBeNull();
    expect(closed.credential).toBeNull();
    // Approving an existing, working account through this route is refused.
    await t.http.post(`/api/v1/admin/staff/signups/${admin.userId}/reject`).set(asAdmin()).expect(409);
  });

  it('refuses an email in use, and is rate limited by address', async () => {
    await resetRateLimits(t);
    const taken = await t.http
      .post('/api/v1/admin/auth/signup')
      .send({ email: admin.email, password })
      .expect(409);
    expect(taken.body.code).toBe('CONFLICT');
    await resetRateLimits(t);
    for (let i = 0; i < 3; i++)
      await t.http.post('/api/v1/admin/auth/signup').send({ email: 'bad', password });
    const limited = await t.http
      .post('/api/v1/admin/auth/signup')
      .send({ email: 'bad', password })
      .expect(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    await resetRateLimits(t);
  });
});

describe('invitation links', () => {
  it('a link makes a working account once, with the invited role', async () => {
    const email = newEmail('invited');
    const created = await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(asAdmin())
      .send({ email, roleKey: 'COMPLIANCE_OFFICER' })
      .expect(201);
    const token: string = created.body.token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t.logs.join('\n')).not.toContain(token);
    const stored = await t.prisma.staffInvitation.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(stored.tokenHash).not.toBe(token);

    const preview = await t.http.post('/api/v1/admin/auth/invitation').send({ token }).expect(200);
    expect(preview.body).toMatchObject({ email, roleKey: 'COMPLIANCE_OFFICER' });

    const accepted = await t.http
      .post('/api/v1/admin/auth/invitation/accept')
      .send({ token, password })
      .expect(201);
    expect(accepted.body.email).toBe(email);
    const user = await t.prisma.user.findUniqueOrThrow({
      where: { email },
      include: { roles: { include: { role: true } } },
    });
    made.push(user.id);
    expect(user.status).toBe('ACTIVE');
    expect(user.roles.map((r) => r.role.key)).toEqual(['COMPLIANCE_OFFICER']);
    await login(email, totpAt(accepted.body.totpSecret, 0)).expect(200);

    const again = await t.http
      .post('/api/v1/admin/auth/invitation/accept')
      .send({ token, password })
      .expect(410);
    expect(again.body.code).toBe('STAFF_INVITE_INVALID');

    const list = await t.http.get('/api/v1/admin/staff/invitations').set(asAdmin()).expect(200);
    expect(list.body.items.find((i: { id: string }) => i.id === created.body.id).status).toBe('USED');
    expect(list.body.roles.map((r: { key: string }) => r.key)).not.toContain('SUPER_ADMIN');
  });

  it('a revoked link stops working; Super administrator and taken emails are refused', async () => {
    const created = await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(asAdmin())
      .send({ email: newEmail('revoked'), roleKey: 'AUDITOR' })
      .expect(201);
    await t.http.post(`/api/v1/admin/staff/invitations/${created.body.id}/revoke`).set(asAdmin()).expect(200);
    await t.http.post('/api/v1/admin/auth/invitation').send({ token: created.body.token }).expect(410);
    await t.http.post(`/api/v1/admin/staff/invitations/${created.body.id}/revoke`).set(asAdmin()).expect(409);

    const superAdmin = await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(asAdmin())
      .send({ email: newEmail('boss'), roleKey: 'SUPER_ADMIN' })
      .expect(400);
    expect(superAdmin.body.code).toBe('VALIDATION_FAILED');
    await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(asAdmin())
      .send({ email: admin.email, roleKey: 'AUDITOR' })
      .expect(409);
  });

  it('a link stops working when the person who sent it is suspended', async () => {
    const sender = await createStaff(t, 'SUPER_ADMIN');
    made.push(sender.userId);
    const created = await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(bearer(sender.accessToken))
      .send({ email: newEmail('orphan'), roleKey: 'AUDITOR' })
      .expect(201);
    await t.prisma.user.update({ where: { id: sender.userId }, data: { status: 'SUSPENDED' } });
    const res = await t.http
      .post('/api/v1/admin/auth/invitation/accept')
      .send({ token: created.body.token, password })
      .expect(410);
    expect(res.body.code).toBe('STAFF_INVITE_INVALID');
  });

  it('only staff:manage holders can invite', async () => {
    const auditor = await createStaff(t, 'AUDITOR');
    made.push(auditor.userId);
    await t.http
      .post('/api/v1/admin/staff/invitations')
      .set(bearer(auditor.accessToken))
      .send({ email: newEmail('nope'), roleKey: 'AUDITOR' })
      .expect(403);
  });
});
