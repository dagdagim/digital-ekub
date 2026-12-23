import { DynamicModule, INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { authenticator } from 'otplib';
import request from 'supertest';
import TestAgent from 'supertest/lib/agent';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap/configure-app';
import { PrismaService } from '../../src/common/persistence/prisma.service';
import { REDIS_CACHE } from '../../src/common/redis/redis.module';
import { FieldCipher } from '../../src/common/security/field-cipher';
import { loadConfig } from '../../src/config/config.service';
import { SecretHasher } from '../../src/modules/auth/application/pin.service';
import { totpAad } from '../../src/modules/auth/application/staff-auth.service';
import { smsSinkKey } from '../../src/modules/notifications/infrastructure/sms-sender';
import { WorkerConsumersModule } from '../../src/worker.module';

export interface TestApp {
  app: INestApplication;
  http: TestAgent;
  prisma: PrismaService;
  redis: Redis;
  /** Every log line written by the app since start (JSON strings). */
  logs: string[];
  close(): Promise<void>;
}

/** Boots the real AppModule (all guards, filters, pipes) with queue consumers in-process. */
export async function createTestApp(
  overrides: Record<string, string> = {},
  extraImports: Array<Type | DynamicModule> = [],
): Promise<TestApp> {
  const logs: string[] = [];
  const logStream = new Writable({
    write(chunk: Buffer, _enc, cb) {
      logs.push(chunk.toString('utf8'));
      cb();
    },
  });
  const config = loadConfig({ ...process.env, ...overrides });
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.forRoot({
        config,
        logStream,
        // DEPLOY_TARGET=vercel brings its own consumers (AppModule) and runs them itself.
        extraImports: [
          ...(config.DEPLOY_TARGET === 'vercel' ? [] : [WorkerConsumersModule.register()]),
          ...extraImports,
        ],
      }),
    ],
  }).compile();
  const app = moduleRef.createNestApplication({ bufferLogs: true, rawBody: true });
  configureApp(app);
  await app.init();
  return {
    app,
    http: request(app.getHttpServer()),
    prisma: app.get(PrismaService),
    redis: app.get<Redis>(REDIS_CACHE),
    logs,
    close: () => app.close(),
  };
}

// ---------------------------------------------------------------- data helpers

let counter = Date.now() % 10_000_000;

/** A fresh valid Ethiopian mobile number per call: national form + E.164. */
export function uniquePhone(): { national: string; e164: string } {
  counter = (counter + 7919) % 10_000_000;
  const subscriber = String(counter).padStart(7, '0');
  return { national: `091${subscriber}`, e164: `+25191${subscriber}` };
}

export function newDevice(platform: 'ANDROID' | 'IOS' | 'WEB' = 'ANDROID') {
  return { installationId: `test-${randomUUID()}`, platform, model: 'Test Phone', appVersion: '1.0.0' };
}

export const GOOD_PIN = '482915';
export const TERMS = { acceptedTermsVersion: '2026-12-01', acceptedPrivacyVersion: '2026-12-01' };

/** Clears rate-limit counters so tests do not affect each other. */
export async function resetRateLimits(t: TestApp): Promise<void> {
  let cursor = '0';
  do {
    const [next, keys] = await t.redis.scan(cursor, 'MATCH', 'rl:*', 'COUNT', 500);
    if (keys.length) await t.redis.del(...keys);
    cursor = next;
  } while (cursor !== '0');
}

export async function waitFor<T>(fn: () => Promise<T | null | undefined>, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v !== null && v !== undefined) return v;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, 100));
  }
}

export interface SinkMessage {
  to: string;
  body: string;
  at: string;
}

export async function sinkMessages(t: TestApp, e164: string): Promise<SinkMessage[]> {
  const raw = await t.redis.lrange(smsSinkKey(e164), 0, -1);
  return raw.map((r) => JSON.parse(r) as SinkMessage);
}

/** Waits for the OTP SMS of a challenge to reach the sink (it goes through BullMQ) and returns the code. */
export async function otpFromSink(t: TestApp, e164: string, after = 0): Promise<string> {
  return waitFor(async () => {
    const messages = await sinkMessages(t, e164);
    const msg = messages.find((m) => Date.parse(m.at) >= after && /\b\d{6}\b/.test(m.body));
    return msg?.body.match(/\b(\d{6})\b/)?.[1] ?? null;
  });
}

export interface RegisteredUser {
  phone: { national: string; e164: string };
  device: ReturnType<typeof newDevice>;
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export async function registerUser(t: TestApp, pin = GOOD_PIN): Promise<RegisteredUser> {
  const phone = uniquePhone();
  const device = newDevice();
  const started = Date.now();
  const reg = await t.http.post('/api/v1/auth/register').send({ phone: phone.national, device }).expect(202);
  const code = await otpFromSink(t, phone.e164, started);
  const verified = await t.http
    .post('/api/v1/auth/verify-otp')
    .send({ challengeId: reg.body.challengeId, code })
    .expect(200);
  const done = await t.http
    .post('/api/v1/auth/register/complete')
    .send({ continuationToken: verified.body.continuationToken, pin, ...TERMS })
    .expect(201);
  return {
    phone,
    device,
    accessToken: done.body.tokens.accessToken,
    refreshToken: done.body.tokens.refreshToken,
    userId: done.body.user.id,
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

// ---------------------------------------------------------------- staff

export interface StaffUser {
  userId: string;
  email: string;
  password: string;
  totpSecret: string;
  /** The TOTP code consumed by the initial login (for replay tests). */
  usedTotp: string;
  accessToken: string;
}

/** Provisions a staff account (same steps as scripts/create-staff.ts) and logs it in. */
export async function createStaff(t: TestApp, roleKey: string): Promise<StaffUser> {
  const email = `staff-${randomUUID()}@test.local`;
  const password = `pw-${randomUUID()}`;
  const totpSecret = authenticator.generateSecret(20);
  const cipher = t.app.get(FieldCipher);
  const passwordHash = await new SecretHasher().hash(password);
  const role = await t.prisma.role.findUniqueOrThrow({ where: { key: roleKey } });
  const user = await t.prisma.user.create({
    data: { kind: 'STAFF', email, status: 'ACTIVE', preferredLocale: 'en' },
  });
  await t.prisma.userCredential.create({
    data: { userId: user.id, passwordHash, totpSecretEnc: cipher.encrypt(totpSecret, totpAad(user.id)) },
  });
  await t.prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
  const usedTotp = authenticator.generate(totpSecret);
  const res = await t.http
    .post('/api/v1/admin/auth/login')
    .send({ email, password, totp: usedTotp })
    .expect(200);
  return { userId: user.id, email, password, totpSecret, usedTotp, accessToken: res.body.accessToken };
}
