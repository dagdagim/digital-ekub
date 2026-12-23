/**
 * Reference data seed. Idempotent: safe to run on every deploy (upserts only, no deletes
 * except stale role→permission links, which mirror the code catalog exactly).
 *
 *  - permissions, roles, role_permissions  (from access-control/domain/catalog.ts)
 *  - platform ledger accounts               (docs/08 §3; per-group/provider accounts are created on demand)
 *  - SANDBOX payment provider               (non-production only, disabled)
 *  - notification templates, version 1      (notifications/domain/catalog.ts; newer versions are DB-only)
 *
 * No users are seeded. Staff accounts are created with scripts/create-staff.ts.
 */
import { EntryDirection, LedgerAccountType, PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLES } from '../../src/modules/access-control/domain/catalog';
import { TEMPLATES } from '../../src/modules/notifications/domain/catalog';

interface PlatformAccount {
  code: string;
  type: LedgerAccountType;
  normal: EntryDirection;
  name: string;
  allowNegative: boolean;
}

const PLATFORM_ACCOUNTS: PlatformAccount[] = [
  {
    code: 'CUSTODY:ASSET:BANK_OPERATING',
    type: 'ASSET',
    normal: 'DEBIT',
    name: 'Platform operating bank account',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:LIABILITY:SUSPENSE',
    type: 'LIABILITY',
    normal: 'CREDIT',
    name: 'Unattributed receipts (suspense)',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:LIABILITY:TAX_PAYABLE',
    type: 'LIABILITY',
    normal: 'CREDIT',
    name: 'Tax payable',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:REVENUE:SUBSCRIPTIONS',
    type: 'REVENUE',
    normal: 'CREDIT',
    name: 'Subscription revenue',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:REVENUE:SERVICE_FEES',
    type: 'REVENUE',
    normal: 'CREDIT',
    name: 'Service fee revenue',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:REVENUE:LATE_FEE_SHARE',
    type: 'REVENUE',
    normal: 'CREDIT',
    name: "Platform's share of late fees",
    allowNegative: false,
  },
  {
    code: 'CUSTODY:REVENUE:FEATURED_LISTINGS',
    type: 'REVENUE',
    normal: 'CREDIT',
    name: 'Featured listing revenue',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:ASSET:COMPANY_FUNDS',
    type: 'ASSET',
    normal: 'DEBIT',
    name: 'Money in company receiving accounts',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:LIABILITY:GUARANTEE_FUND',
    type: 'LIABILITY',
    normal: 'CREDIT',
    name: 'Guarantee fund (covers defaults after payout)',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:EXPENSE:PROVIDER_FEES',
    type: 'EXPENSE',
    normal: 'DEBIT',
    name: 'Provider fees',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:EXPENSE:LOSSES',
    type: 'EXPENSE',
    normal: 'DEBIT',
    name: 'Approved write-offs',
    allowNegative: false,
  },
  {
    code: 'CUSTODY:EQUITY:PLATFORM_CAPITAL',
    type: 'EQUITY',
    normal: 'CREDIT',
    name: 'Platform capital',
    allowNegative: false,
  },
];

export async function seed(prisma: PrismaClient, env: { production: boolean }): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      for (const p of PERMISSIONS) {
        const data = {
          description: p.description,
          requiresStepUp: 'requiresStepUp' in p ? p.requiresStepUp : false,
          requiresDualControl: 'requiresDualControl' in p ? p.requiresDualControl : false,
        };
        await tx.permission.upsert({ where: { key: p.key }, create: { key: p.key, ...data }, update: data });
      }
      const permIds = new Map(
        (await tx.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]),
      );

      for (const r of ROLES) {
        const role = await tx.role.upsert({
          where: { key: r.key },
          create: { key: r.key, name: r.name, appliesTo: r.appliesTo, isSystem: true },
          update: { name: r.name, appliesTo: r.appliesTo },
        });
        const wanted = r.permissions.map((k) => {
          const id = permIds.get(k);
          if (!id) throw new Error(`Role ${r.key} references unknown permission ${k}`);
          return id;
        });
        await tx.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: { notIn: wanted } } });
        await tx.rolePermission.createMany({
          data: wanted.map((permissionId) => ({ roleId: role.id, permissionId })),
          skipDuplicates: true,
        });
      }

      for (const a of PLATFORM_ACCOUNTS) {
        await tx.ledgerAccount.upsert({
          where: { code: a.code },
          create: {
            code: a.code,
            book: 'CUSTODY',
            type: a.type,
            normalBalance: a.normal,
            ownerType: 'PLATFORM',
            name: a.name,
            allowNegative: a.allowNegative,
          },
          update: { name: a.name },
        });
      }

      // Version 1 mirrors the code catalog; wording changes in production are new DB versions.
      for (const [key, def] of Object.entries(TEMPLATES)) {
        for (const locale of ['am', 'en'] as const) {
          for (const channel of def.channels) {
            const sms = 'sms' in def ? def.sms : undefined;
            const title = channel === 'SMS' ? null : def.title[locale];
            const body = channel === 'SMS' ? sms![locale] : def.body[locale];
            await tx.notificationTemplate.upsert({
              where: { key_locale_channel_version: { key, locale, channel, version: 1 } },
              create: { key, locale, channel, version: 1, title, body, isActive: true },
              update: { title, body },
            });
          }
        }
      }

      if (!env.production) {
        await tx.paymentProvider.upsert({
          where: { code: 'SANDBOX' },
          create: {
            code: 'SANDBOX',
            displayName: 'Sandbox (test only)',
            environment: 'SANDBOX',
            isEnabled: true, // still gated by SANDBOX_PROVIDER_ENABLED; forbidden in production
            supportsCollection: true,
            supportsDisbursement: true,
            supportsRefund: true,
            secretRef: 'sandbox/none',
          },
          update: { isEnabled: true },
        });
      }
    },
    { timeout: 60_000 },
  );
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seed(prisma, { production: process.env.NODE_ENV === 'production' });
    console.log(
      `seeded ${PERMISSIONS.length} permissions, ${ROLES.length} roles, ${PLATFORM_ACCOUNTS.length} platform accounts, ${Object.keys(TEMPLATES).length} notification templates`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
