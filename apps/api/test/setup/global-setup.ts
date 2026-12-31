/**
 * Starts PostgreSQL 18 + two Redis instances (Testcontainers), applies migrations
 * (including constraints.sql) and the reference seed once for the whole run.
 * With TEST_USE_COMPOSE=1 it uses the infra/docker compose services instead
 * (database `ekub_test`, Redis db 1/2) — faster locally, nothing to pull.
 */
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer } from '@testcontainers/redis';
import { PrismaClient } from '@prisma/client';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { seed } from '../../prisma/seed/seed';
import { TEST_ENV_FILE } from './paths';

export default async function globalSetup(): Promise<void> {
  let databaseUrl: string;
  let queueUrl: string;
  let cacheUrl: string;
  const handles: Array<{ stop: () => Promise<unknown> }> = [];

  if (process.env.TEST_USE_COMPOSE === '1') {
    databaseUrl =
      process.env.TEST_DATABASE_URL ??
      'postgresql://ekub:ekub_local_only@localhost:5442/ekub_test?schema=public';
    queueUrl = process.env.TEST_REDIS_QUEUE_URL ?? 'redis://localhost:6390/1';
    cacheUrl = process.env.TEST_REDIS_CACHE_URL ?? 'redis://localhost:6391/2';
  } else {
    const [pg, rq, rc] = await Promise.all([
      // A busy Docker host can take minutes to report Postgres healthy.
      new PostgreSqlContainer('postgres:18-alpine').withDatabase('ekub').withStartupTimeout(300_000).start(),
      new RedisContainer('redis:7-alpine').start(),
      new RedisContainer('redis:7-alpine').start(),
    ]);
    handles.push(pg, rq, rc);
    databaseUrl = pg.getConnectionUri();
    queueUrl = rq.getConnectionUrl();
    cacheUrl = rc.getConnectionUrl();
  }

  const reset = process.env.TEST_USE_COMPOSE === '1';
  const prismaCli = join(__dirname, '../../node_modules/prisma/build/index.js');
  execFileSync(
    process.execPath,
    [
      prismaCli,
      ...(reset ? ['migrate', 'reset', '--force', '--skip-seed', '--skip-generate'] : ['migrate', 'deploy']),
    ],
    {
      cwd: join(__dirname, '../..'),
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    },
  );

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  await seed(prisma, { production: false });
  // Signing is required by default; most suites test the plain "I agree" path, so the shared database
  // starts with it off. The signatures suite turns it on where it tests it.
  await prisma.systemConfig.upsert({
    where: { key: 'agreements.signature_required' },
    create: { key: 'agreements.signature_required', value: false },
    update: { value: false },
  });
  await prisma.$disconnect();

  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const env = {
    NODE_ENV: 'test',
    LOG_LEVEL: 'info',
    DATABASE_URL: databaseUrl,
    REDIS_QUEUE_URL: queueUrl,
    REDIS_CACHE_URL: cacheUrl,
    JWT_PRIVATE_KEY_PEM: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    HMAC_PEPPER: randomBytes(48).toString('base64url'),
    FIELD_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    ADMIN_ROUTES_ENABLED: 'true',
    SMS_PROVIDER: 'sink',
    PUSH_PROVIDER: 'sink',
    // Deterministic delivery in tests; quiet hours are covered by unit tests.
    NOTIFICATION_QUIET_HOURS: '',
    // No MinIO/ClamAV in tests: in-memory storage and the EICAR signature scanner (test-only).
    STORAGE_DRIVER: 'memory',
    MALWARE_SCANNER: 'signature',
    PUBLIC_EKUB_ENABLED: 'true',
    SANDBOX_PROVIDER_ENABLED: 'true',
  };
  mkdirSync(join(TEST_ENV_FILE, '..'), { recursive: true });
  writeFileSync(TEST_ENV_FILE, JSON.stringify(env));
  (globalThis as { __TEST_CONTAINERS__?: typeof handles }).__TEST_CONTAINERS__ = handles;
}
