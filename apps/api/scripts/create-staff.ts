/**
 * Creates (or re-keys) a staff account with a role, password and TOTP secret.
 *   pnpm --filter @digital-ekub/api exec tsx scripts/create-staff.ts --email ops@example.et --role FINANCE_OPERATOR
 * Prints the generated password and the otpauth:// URI ONCE to stdout; nothing is logged elsewhere.
 * With --password-stdin the password is read from stdin instead (at least 12 characters) and is
 * not printed, so a person can choose their own, e.g. in Git Bash:
 *   read -rs -p 'Password: ' P; echo; printf '%s' "$P" | npx tsx scripts/create-staff.ts \
 *     --email you@example.et --role SUPER_ADMIN --password-stdin; unset P
 * Production: run via the break-glass runbook (docs/14 §7); every run is audited.
 */
import { authenticator } from 'otplib';
import { loadConfig, AppConfigService } from '../src/config/config.service';
import { FieldCipher } from '../src/common/security/field-cipher';
import { randomToken } from '../src/common/security/crypto';
import { SecretHasher } from '../src/modules/auth/application/pin.service';
import { totpAad } from '../src/modules/auth/application/staff-auth.service';
import { ROLES } from '../src/modules/access-control/domain/catalog';
import { AuditService } from '../src/modules/audit/audit.service';
import { PrismaService } from '../src/common/persistence/prisma.service';

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const email = arg('email')?.trim().toLowerCase();
  const roleKey = arg('role');
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('--email is required');
  const role = ROLES.find((r) => r.key === roleKey && r.appliesTo === 'STAFF');
  if (!role)
    throw new Error(
      `--role must be one of ${ROLES.filter((r) => r.appliesTo === 'STAFF')
        .map((r) => r.key)
        .join(', ')}`,
    );

  const own = process.argv.includes('--password-stdin');
  const chosen = own ? await readStdin() : null;
  if (chosen !== null && (chosen.length < 12 || chosen.length > 256))
    throw new Error('the password must be 12 to 256 characters');

  // A remote database (production) needs its own encryption key: without it the local
  // development key would be used, and the two-factor secret could not be read at sign-in.
  const dbHost = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? '').hostname;
    } catch {
      return '';
    }
  })();
  if (!['localhost', '127.0.0.1', '::1', ''].includes(dbHost) && !process.env.FIELD_ENCRYPTION_KEY)
    throw new Error('FIELD_ENCRYPTION_KEY must be set (the same as on the server) for a remote database');

  const config = new AppConfigService(loadConfig());
  const prisma = new PrismaService(config);
  const cipher = new FieldCipher(config);
  const hasher = new SecretHasher();
  const audit = new AuditService(prisma);

  const password = chosen ?? randomToken(18);
  const totpSecret = authenticator.generateSecret(20);
  const passwordHash = await hasher.hash(password);

  try {
    await prisma.inTransaction(async (tx) => {
      const dbRole = await tx.role.findUniqueOrThrow({ where: { key: role.key } });
      let user = await tx.user.findUnique({ where: { email } });
      if (user && user.kind !== 'STAFF') throw new Error('email belongs to a non-staff account');
      user ??= await tx.user.create({
        data: { kind: 'STAFF', email, status: 'ACTIVE', preferredLocale: 'en' },
      });
      const totpSecretEnc = cipher.encrypt(totpSecret, totpAad(user.id));
      await tx.userCredential.upsert({
        where: { userId: user.id },
        create: { userId: user.id, passwordHash, totpSecretEnc, failedPinAttempts: 0 },
        update: { passwordHash, totpSecretEnc, failedPinAttempts: 0, pinLockedUntil: null },
      });
      const existing = await tx.userRole.findFirst({
        where: { userId: user.id, roleId: dbRole.id, revokedAt: null },
      });
      if (!existing) await tx.userRole.create({ data: { userId: user.id, roleId: dbRole.id } });
      await audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'admin.staff.provision',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { role: role.key, credentialsRotated: true },
      });
    });
  } finally {
    await prisma.$disconnect();
  }

  process.stdout.write(
    [
      `staff account ready: ${email} (${role.key})`,
      ...(chosen === null ? [`password: ${password}`] : ['password: the one you chose (not shown)']),
      `totp:     ${authenticator.keyuri(email, 'Digital Ekub Admin', totpSecret)}`,
      `key for typing into an authenticator app: ${totpSecret}`,
      'Store these in the password manager now; they are not shown again.',
      '',
    ].join('\n'),
  );
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
