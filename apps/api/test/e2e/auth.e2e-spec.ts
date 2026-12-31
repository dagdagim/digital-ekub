/**
 * AUTH-01 … AUTH-10 (docs/13 §2). Real PostgreSQL + Redis + BullMQ; OTPs are read
 * from the SMS sink after passing through the notifications-critical queue.
 */
import { SignJWT } from 'jose';
import { createPrivateKey } from 'node:crypto';
import {
  bearer,
  GOOD_PIN,
  newDevice,
  otpFromSink,
  registerUser,
  resetRateLimits,
  sinkMessages,
  TERMS,
  TestApp,
  createTestApp,
  uniquePhone,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

async function startRegistration(phone = uniquePhone()) {
  const started = Date.now();
  const res = await t.http
    .post('/api/v1/auth/register')
    .send({ phone: phone.national, device: newDevice() })
    .expect(202);
  return { phone, challengeId: res.body.challengeId as string, started, body: res.body };
}

describe('AUTH-01 valid registration', () => {
  it('OTP → PIN → tokens; user ACTIVE L0 with CUSTOMER role, session and trusted device', async () => {
    const u = await registerUser(t);
    const user = await t.prisma.user.findUniqueOrThrow({
      where: { id: u.userId },
      include: { roles: { include: { role: true } }, devices: true, sessions: true, credential: true },
    });
    expect(user.status).toBe('ACTIVE');
    expect(user.kycLevel).toBe('L0_PHONE');
    expect(user.phoneE164).toBe(u.phone.e164);
    expect(user.termsVersion).toBe(TERMS.acceptedTermsVersion);
    expect(user.roles.map((r) => r.role.key)).toEqual(['CUSTOMER']);
    expect(user.devices).toHaveLength(1);
    expect(user.devices[0]!.trustedAt).not.toBeNull();
    expect(user.sessions).toHaveLength(1);
    expect(user.credential!.pinHash).toMatch(/^\$argon2id\$/);

    const me = await t.http.get('/api/v1/users/me').set(bearer(u.accessToken)).expect(200);
    expect(me.body).toMatchObject({
      id: u.userId,
      status: 'ACTIVE',
      kycLevel: 'L0_PHONE',
      roles: ['CUSTOMER'],
    });
    expect(me.body.phoneMasked).toMatch(/^\+2519\*{4}\d{4}$/);
  });

  it('rejects weak PINs and outdated terms without consuming the continuation token', async () => {
    const { phone, challengeId, started } = await startRegistration();
    const code = await otpFromSink(t, phone.e164, started);
    const { body } = await t.http.post('/api/v1/auth/verify-otp').send({ challengeId, code }).expect(200);

    const weak = await t.http
      .post('/api/v1/auth/register/complete')
      .send({ continuationToken: body.continuationToken, pin: '123456', ...TERMS })
      .expect(422);
    expect(weak.body.code).toBe('WEAK_PIN');

    const terms = await t.http
      .post('/api/v1/auth/register/complete')
      .send({
        continuationToken: body.continuationToken,
        pin: GOOD_PIN,
        ...TERMS,
        acceptedTermsVersion: '2020-01-01',
      })
      .expect(422);
    expect(terms.body.code).toBe('TERMS_VERSION_OUTDATED');

    await t.http
      .post('/api/v1/auth/register/complete')
      .send({ continuationToken: body.continuationToken, pin: GOOD_PIN, ...TERMS })
      .expect(201);
    // single use
    const again = await t.http
      .post('/api/v1/auth/register/complete')
      .send({ continuationToken: body.continuationToken, pin: GOOD_PIN, ...TERMS })
      .expect(401);
    expect(again.body.code).toBe('CONTINUATION_TOKEN_INVALID');
  });
});

describe('AUTH-02 invalid OTP', () => {
  it('400 OTP_INVALID with attempts decremented; after 5 failures 423', async () => {
    const { phone, challengeId, started } = await startRegistration();
    const code = await otpFromSink(t, phone.e164, started);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 1; i <= 5; i++) {
      const res = await t.http.post('/api/v1/auth/verify-otp').send({ challengeId, code: wrong }).expect(400);
      expect(res.body.code).toBe('OTP_INVALID');
      expect(res.body.attemptsRemaining).toBe(5 - i);
    }
    const locked = await t.http.post('/api/v1/auth/verify-otp').send({ challengeId, code }).expect(423);
    expect(locked.body.code).toBe('OTP_ATTEMPTS_EXCEEDED');
  });

  it('never returns or stores the code in clear', async () => {
    const { phone, challengeId, started, body } = await startRegistration();
    const code = await otpFromSink(t, phone.e164, started);
    expect(JSON.stringify(body)).not.toContain(code);
    const row = await t.prisma.otpChallenge.findUniqueOrThrow({ where: { id: challengeId } });
    expect(row.codeHash).not.toContain(code);
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('AUTH-03 expired OTP', () => {
  it('410 OTP_EXPIRED', async () => {
    const { phone, challengeId, started } = await startRegistration();
    const code = await otpFromSink(t, phone.e164, started);
    await t.prisma.otpChallenge.update({
      where: { id: challengeId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await t.http.post('/api/v1/auth/verify-otp').send({ challengeId, code }).expect(410);
    expect(res.body.code).toBe('OTP_EXPIRED');
  });
});

describe('AUTH-04 duplicate phone', () => {
  it('start step does not reveal an existing account (same 202 shape, no code sent)', async () => {
    const u = await registerUser(t);
    // Move past the per-phone resend cooldown left by the registration itself.
    await t.prisma.otpChallenge.updateMany({
      where: { phoneE164: u.phone.e164 },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const before = Date.now();
    const res = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: u.phone.national, device: newDevice() })
      .expect(202);
    expect(Object.keys(res.body).sort()).toEqual(['challengeId', 'expiresAt', 'resendAvailableAt']);
    const msg = await waitFor(async () =>
      (await sinkMessages(t, u.phone.e164)).find((m) => Date.parse(m.at) >= before),
    );
    expect(msg.body).not.toMatch(/\d{6}/);
    expect(msg.body).toMatch(/already have an account|ተመዝግቧል/);
  });

  it('409 PHONE_ALREADY_REGISTERED when two registrations race to completion', async () => {
    const phone = uniquePhone();
    const a = await startRegistration(phone);
    const codeA = await otpFromSink(t, phone.e164, a.started);
    // Let the resend cooldown pass for the second challenge.
    await t.prisma.otpChallenge.update({
      where: { id: a.challengeId },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const b = await startRegistration(phone);
    const codeB = await waitFor(async () => {
      const msgs = await sinkMessages(t, phone.e164);
      const codes = msgs.map((m) => m.body.match(/\b(\d{6})\b/)?.[1]).filter(Boolean);
      return codes.length >= 2 ? codes[0] : null; // newest first
    });
    const va = await t.http
      .post('/api/v1/auth/verify-otp')
      .send({ challengeId: a.challengeId, code: codeA })
      .expect(200);
    const vb = await t.http
      .post('/api/v1/auth/verify-otp')
      .send({ challengeId: b.challengeId, code: codeB })
      .expect(200);
    await t.http
      .post('/api/v1/auth/register/complete')
      .send({ continuationToken: va.body.continuationToken, pin: GOOD_PIN, ...TERMS })
      .expect(201);
    const dup = await t.http
      .post('/api/v1/auth/register/complete')
      .send({ continuationToken: vb.body.continuationToken, pin: GOOD_PIN, ...TERMS })
      .expect(409);
    expect(dup.body.code).toBe('PHONE_ALREADY_REGISTERED');
    expect(await t.prisma.user.count({ where: { phoneE164: phone.e164 } })).toBe(1);
  });
});

describe('AUTH-05 expired refresh token', () => {
  it('401 REFRESH_TOKEN_INVALID', async () => {
    const u = await registerUser(t);
    await t.prisma.refreshToken.updateMany({
      where: { session: { userId: u.userId } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(401);
    expect(res.body.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('rotates on every use', async () => {
    const u = await registerUser(t);
    const r1 = await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(200);
    expect(r1.body.refreshToken).not.toBe(u.refreshToken);
    await t.http.get('/api/v1/users/me').set(bearer(r1.body.accessToken)).expect(200);
  });
});

describe('AUTH-06 refresh token reuse', () => {
  it('revokes the whole family, records a risk event and queues a security alert', async () => {
    const u = await registerUser(t);
    const r1 = await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(200);
    // The client moves on with the new token...
    const r2 = await t.http
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: r1.body.refreshToken })
      .expect(200);

    // ...so the first token coming back now is someone else's copy.
    const reuse = await t.http
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: u.refreshToken })
      .expect(401);
    expect(reuse.body.code).toBe('SESSION_REVOKED');

    // The legitimately rotated token is dead too, and so is the access token.
    await t.http.post('/api/v1/auth/refresh').send({ refreshToken: r2.body.refreshToken }).expect(401);
    const denied = await t.http.get('/api/v1/users/me').set(bearer(r2.body.accessToken)).expect(401);
    expect(denied.body.code).toBe('SESSION_REVOKED');

    const session = await t.prisma.session.findFirstOrThrow({ where: { userId: u.userId } });
    expect(session.revokeReason).toBe('REUSE_DETECTED');
    expect(
      await t.prisma.riskEvent.count({ where: { subjectUserId: u.userId, type: 'REFRESH_TOKEN_REUSE' } }),
    ).toBe(1);
    expect(
      await t.prisma.outboxEvent.count({ where: { aggregateId: u.userId, eventType: 'security.alert' } }),
    ).toBeGreaterThanOrEqual(1);
    const sms = await waitFor(async () =>
      (await sinkMessages(t, u.phone.e164)).find((m) => /suspicious|አጠራጣሪ/.test(m.body)),
    );
    expect(sms.body).not.toMatch(/\d{6}/);
  });

  it('parallel refreshes after an idle spell share one result and keep the person signed in', async () => {
    const u = await registerUser(t);
    const [a, b, c] = await Promise.all(
      [1, 2, 3].map(() => t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken })),
    );
    for (const r of [a, b, c]) expect(r!.status).toBe(200);
    expect(new Set([a, b, c].map((r) => r!.body.refreshToken)).size).toBe(1);
    await t.http.get('/api/v1/users/me').set(bearer(b!.body.accessToken)).expect(200);
    await t.http.post('/api/v1/auth/refresh').send({ refreshToken: a!.body.refreshToken }).expect(200);
    expect(await t.prisma.riskEvent.count({ where: { subjectUserId: u.userId } })).toBe(0);
    expect(
      await t.prisma.outboxEvent.count({ where: { aggregateId: u.userId, eventType: 'security.alert' } }),
    ).toBe(0);
  });

  it('a refresh whose reply was lost can be sent again and gets the same new token', async () => {
    const u = await registerUser(t);
    const lost = await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(200);
    const again = await t.http
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: u.refreshToken })
      .expect(200);
    expect(again.body.refreshToken).toBe(lost.body.refreshToken);
    await t.http.get('/api/v1/users/me').set(bearer(again.body.accessToken)).expect(200);
    const session = await t.prisma.session.findFirstOrThrow({ where: { userId: u.userId } });
    expect(session.revokedAt).toBeNull();
  });

  it('long after, the old token coming back is reuse', async () => {
    const u = await registerUser(t);
    await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(200);
    await t.prisma.refreshToken.updateMany({
      where: { session: { userId: u.userId }, usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - 10 * 60_000) },
    });
    const late = await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(401);
    expect(late.body.code).toBe('SESSION_REVOKED');
  });
});

describe('AUTH-07 unauthorized access', () => {
  it('no token, malformed token, expired token and wrong audience are all 401', async () => {
    await t.http.get('/api/v1/users/me').expect(401);
    await t.http.get('/api/v1/users/me').set(bearer('not-a-jwt')).expect(401);

    const u = await registerUser(t);
    const [, payloadB64] = u.accessToken.split('.');
    const claims = JSON.parse(Buffer.from(payloadB64!, 'base64url').toString()) as Record<string, unknown>;
    const key = createPrivateKey(process.env.JWT_PRIVATE_KEY_PEM!);
    const expired = await new SignJWT({ sid: claims.sid, knd: claims.knd })
      .setProtectedHeader({ alg: 'ES256', kid: 'dev-1', typ: 'at+jwt' })
      .setSubject(claims.sub as string)
      .setIssuer('digital-ekub')
      .setAudience('app')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 1200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 600)
      .sign(key);
    const res = await t.http.get('/api/v1/users/me').set(bearer(expired)).expect(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');

    // Customer token on an admin route.
    await t.http.get('/api/v1/admin/audit/chain-status').set(bearer(u.accessToken)).expect(401);
  });

  it('rejects a token signed with another key', async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const forged = await new SignJWT({ sid: '00000000-0000-7000-8000-000000000000', knd: 'CUSTOMER' })
      .setProtectedHeader({ alg: 'ES256', kid: 'dev-1', typ: 'at+jwt' })
      .setSubject('00000000-0000-7000-8000-000000000000')
      .setIssuer('digital-ekub')
      .setAudience('app')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    await t.http.get('/api/v1/users/me').set(bearer(forged)).expect(401);
  });
});

describe('AUTH-08 PIN brute force', () => {
  it('locks after 5 failures, sends a security SMS, and backs off exponentially', async () => {
    const u = await registerUser(t);
    const login = (pin: string) =>
      t.http.post('/api/v1/auth/login').send({ phone: u.phone.national, pin, device: u.device });

    for (let i = 1; i <= 4; i++) {
      const r = await login('000000').expect(401);
      expect(r.body.code).toBe('INVALID_CREDENTIALS');
    }
    const fifth = await login('000000').expect(423);
    expect(fifth.body.code).toBe('ACCOUNT_LOCKED');

    await resetRateLimits(t);
    // Correct PIN is refused while locked.
    const stillLocked = await login(GOOD_PIN).expect(423);
    expect(stillLocked.body.code).toBe('ACCOUNT_LOCKED');

    const cred = await t.prisma.userCredential.findUniqueOrThrow({ where: { userId: u.userId } });
    const firstLockMinutes = (cred.pinLockedUntil!.getTime() - Date.now()) / 60_000;
    expect(firstLockMinutes).toBeGreaterThan(28);
    expect(firstLockMinutes).toBeLessThanOrEqual(30);

    await waitFor(async () => (await sinkMessages(t, u.phone.e164)).find((m) => /locked|ተቆልፏል/.test(m.body)));

    // Second lock level doubles the duration.
    await t.prisma.userCredential.update({
      where: { userId: u.userId },
      data: { pinLockedUntil: new Date(Date.now() - 1000) },
    });
    await resetRateLimits(t); // login-phone limit is 5 per 15 min (tested in SEC-03)
    for (let i = 1; i <= 4; i++) await login('000000').expect(401);
    await login('000000').expect(423);
    const cred2 = await t.prisma.userCredential.findUniqueOrThrow({ where: { userId: u.userId } });
    const secondLockMinutes = (cred2.pinLockedUntil!.getTime() - Date.now()) / 60_000;
    expect(secondLockMinutes).toBeGreaterThan(58);
    expect(secondLockMinutes).toBeLessThanOrEqual(60);

    expect(
      await t.prisma.auditLog.count({
        where: { actorId: u.userId, action: 'auth.login', outcome: 'DENIED' },
      }),
    ).toBe(10);
  });

  it('unknown phone and wrong PIN are indistinguishable', async () => {
    const unknown = await t.http
      .post('/api/v1/auth/login')
      .send({ phone: uniquePhone().national, pin: GOOD_PIN, device: newDevice() })
      .expect(401);
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('AUTH-09 new device login', () => {
  it('requires OTP (202), then trusts the device, records the payout-hold start and alerts by SMS', async () => {
    const u = await registerUser(t);
    const other = newDevice('IOS');
    const before = Date.now();
    const challenge = await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: GOOD_PIN, device: other })
      .expect(202);
    expect(challenge.body.reason).toBe('NEW_DEVICE');
    expect(challenge.body.accessToken).toBeUndefined();

    const code = await otpFromSink(t, u.phone.e164, before);
    const v = await t.http
      .post('/api/v1/auth/verify-otp')
      .send({ challengeId: challenge.body.challengeId, code })
      .expect(200);
    // A registration continuation cannot be used for device verification and vice versa.
    expect(v.body.purpose).toBe('LOGIN_NEW_DEVICE');
    const done = await t.http
      .post('/api/v1/auth/login/device-verified')
      .send({ continuationToken: v.body.continuationToken })
      .expect(200);
    expect(done.body.tokens.accessToken).toBeDefined();

    const device = await t.prisma.device.findFirstOrThrow({
      where: { userId: u.userId, installationId: other.installationId },
    });
    expect(device.trustedAt).not.toBeNull();
    // Payout eligibility (Phase 4) holds payouts until trustedAt + NEW_DEVICE_PAYOUT_HOLD_HOURS.
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'auth.device_trusted', resourceId: device.id },
    });
    expect(audit.changes).toMatchObject({ payoutHoldHours: 48 });
    await waitFor(async () =>
      (await sinkMessages(t, u.phone.e164)).find((m) => /new device|አዲስ መሳሪያ/.test(m.body)),
    );

    // Same device logs in directly afterwards.
    await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: GOOD_PIN, device: other })
      .expect(200);
  });
});

describe('AUTH-10 revoked session denied within access-token lifetime', () => {
  it('logout denylists the session immediately', async () => {
    const u = await registerUser(t);
    await t.http.get('/api/v1/users/me').set(bearer(u.accessToken)).expect(200);
    await t.http.post('/api/v1/auth/logout').set(bearer(u.accessToken)).expect(204);
    const res = await t.http.get('/api/v1/users/me').set(bearer(u.accessToken)).expect(401);
    expect(res.body.code).toBe('SESSION_REVOKED');
    await t.http.post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken }).expect(401);
  });

  it('revoking another session from the device list (with step-up) kills it', async () => {
    const u = await registerUser(t);
    const second = await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: GOOD_PIN, device: u.device })
      .expect(200);
    const list = await t.http.get('/api/v1/auth/sessions').set(bearer(u.accessToken)).expect(200);
    // A bare array, as the contract documents (the mobile client parses it strictly).
    expect(Array.isArray(list.body)).toBe(true);
    expect(list.body).toHaveLength(2);
    const devices = await t.http.get('/api/v1/auth/devices').set(bearer(u.accessToken)).expect(200);
    expect(Array.isArray(devices.body)).toBe(true);
    const target = list.body.find((s: { current: boolean }) => !s.current);

    const noStepUp = await t.http
      .delete(`/api/v1/auth/sessions/${target.id}`)
      .set(bearer(u.accessToken))
      .expect(401);
    expect(noStepUp.body.code).toBe('STEP_UP_REQUIRED');
    await t.http.post('/api/v1/auth/step-up').set(bearer(u.accessToken)).send({ pin: GOOD_PIN }).expect(200);
    await t.http.delete(`/api/v1/auth/sessions/${target.id}`).set(bearer(u.accessToken)).expect(204);

    await t.http.get('/api/v1/users/me').set(bearer(second.body.tokens.accessToken)).expect(401);
    await t.http.get('/api/v1/users/me').set(bearer(u.accessToken)).expect(200);
  });

  it('PIN reset revokes every session', async () => {
    const u = await registerUser(t);
    const before = Date.now();
    const start = await t.http.post('/api/v1/auth/pin/reset').send({ phone: u.phone.national }).expect(202);
    const code = await otpFromSink(t, u.phone.e164, before);
    const v = await t.http
      .post('/api/v1/auth/verify-otp')
      .send({ challengeId: start.body.challengeId, code })
      .expect(200);
    await t.http
      .post('/api/v1/auth/pin/reset/complete')
      .send({ continuationToken: v.body.continuationToken, newPin: '739164' })
      .expect(204);
    await t.http.get('/api/v1/users/me').set(bearer(u.accessToken)).expect(401);
    await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: '739164', device: u.device })
      .expect(200);
  });
});
