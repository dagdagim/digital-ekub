/**
 * Prepares a performance-test environment (docs/13 §7, tests/perf): N customers with one PIN and
 * one trusted device each, so k6 can sign in without SMS codes, plus the k6 settings file.
 *   PERF_PIN=<6 digits> pnpm --filter @digital-ekub/api perf:seed --count 500 --out ../../tests/perf/.env.perf
 * Refused in staging and production unless PERF_ENVIRONMENT=dedicated marks a separate perf stack. The users carry a reserved number range (+2519700xxxxx) and
 * are verified (L1) with a profile, like an active customer. Safe to re-run.
 */
import { writeFileSync } from 'node:fs';
import { loadConfig, AppConfigService } from '../src/config/config.service';
import { hmacSha256Hex } from '../src/common/security/crypto';
import { PrismaService } from '../src/common/persistence/prisma.service';
import { SecretHasher } from '../src/modules/auth/application/pin.service';

const PHONE_PREFIX = '+2519700';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function perfPhone(i: number): string {
  return `${PHONE_PREFIX}${String(i).padStart(5, '0')}`;
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Environment provided by the platform.
  }
  const config = new AppConfigService(loadConfig());
  const dedicated = process.env.PERF_ENVIRONMENT === 'dedicated';
  if (['production', 'staging'].includes(config.get('NODE_ENV')) && !dedicated) {
    throw new Error(
      'perf:seed runs only in development or a dedicated perf stack (PERF_ENVIRONMENT=dedicated)',
    );
  }
  const count = Number(arg('count') ?? '500');
  if (!Number.isInteger(count) || count < 1 || count > 99_999) throw new Error('--count must be 1..99999');
  const pin = process.env.PERF_PIN ?? '';
  if (!/^\d{6}$/.test(pin)) throw new Error('set PERF_PIN to a 6-digit test PIN');

  const prisma = new PrismaService(config);
  const pinHash = await new SecretHasher().hash(pin); // one hash (salted) shared by all test users
  const customerRole = await prisma.role.findUniqueOrThrow({ where: { key: 'CUSTOMER' } });
  const now = new Date();
  try {
    for (let start = 0; start < count; start += 100) {
      const batch = Array.from({ length: Math.min(100, count - start) }, (_, k) => start + k);
      await prisma.$transaction(
        batch.map((i) =>
          prisma.user.upsert({
            where: { phoneE164: perfPhone(i) },
            update: {
              status: 'ACTIVE',
              credential: { update: { pinHash, failedPinAttempts: 0, pinLockedUntil: null } },
            },
            create: {
              kind: 'CUSTOMER',
              phoneE164: perfPhone(i),
              status: 'ACTIVE',
              kycLevel: 'L1_BASIC',
              preferredLocale: 'en',
              phoneVerifiedAt: now,
              termsVersion: config.get('CURRENT_TERMS_VERSION'),
              privacyVersion: config.get('CURRENT_PRIVACY_VERSION'),
              termsAcceptedAt: now,
              credential: { create: { pinHash, pinSetAt: now } },
              roles: { create: { roleId: customerRole.id } },
              profile: {
                create: { givenName: `Perf${i}`, fatherName: 'Load', dateOfBirth: new Date('1990-01-01') },
              },
              devices: { create: { installationId: `perf-device-${i}`, platform: 'WEB', trustedAt: now } },
            },
          }),
        ),
      );
    }
    const out = arg('out');
    if (out) {
      // The sandbox provider signs callbacks with a key derived from the pepper (sandbox.adapter).
      const sandboxKey = hmacSha256Hex(config.hmacPepper, 'sandbox-webhook-signing-v1');
      writeFileSync(
        out,
        [
          `PERF_USERS=${count}`,
          `PERF_PHONE_PREFIX=${PHONE_PREFIX}`,
          `PERF_PIN=${pin}`,
          `SANDBOX_WEBHOOK_KEY=${sandboxKey}`,
          '',
        ].join('\n'),
        { mode: 0o600 },
      );
    }
    console.log(
      `perf users ready: ${count} (${perfPhone(0)}…${perfPhone(count - 1)})${out ? `; settings in ${out}` : ''}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
