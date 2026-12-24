/**
 * Fills a DEVELOPMENT database with a small, realistic demo of the product: plans and the featured
 * price, a company collection account, a running Ekub with paid / waiting-for-check / due turns, a
 * pending swap, a random-draw Ekub ready to draw, a goal Ekub, two public Ekubs on Discover (one
 * featured, one waiting for its transfer to be checked) and a company-run Ekub with applicants.
 *
 *   pnpm --filter @digital-ekub/api demo:seed --out .env.demo
 *
 * Everything goes through the real API (in-process, no port), so rules, agreement hashes, the
 * ledger and the audit log stay consistent. Customers use a reserved number range (+2519701000xx)
 * with one trusted web device each, so they sign in with the PIN only. The PIN comes from DEMO_PIN
 * or is generated; it is written only to the --out file (mode 600, git-ignored), never printed.
 * Staff steps (maker-checker approvals) use throwaway staff accounts whose secrets live only in
 * memory; they are suspended when the seed ends. Refused outside development. Runs once: a second
 * run finds the demo organizer's Ekubs and stops.
 */
import { NestFactory } from '@nestjs/core';
import Redis from 'ioredis';
import { randomInt, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { Writable } from 'node:stream';
import { authenticator } from 'otplib';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap/configure-app';
import { PrismaService } from '../src/common/persistence/prisma.service';
import { REDIS_CACHE } from '../src/common/redis/redis.module';
import { FieldCipher } from '../src/common/security/field-cipher';
import { loadConfig } from '../src/config/config.service';
import { RoundsService } from '../src/modules/ekub/application/rounds.service';
import { DiscoveryService } from '../src/modules/ekub/application/discovery.service';
import { SecretHasher } from '../src/modules/auth/application/pin.service';
import { totpAad } from '../src/modules/auth/application/staff-auth.service';
import { WebhooksService } from '../src/modules/payments/application/webhooks.service';
import { SandboxPaymentAdapter } from '../src/modules/payments/infrastructure/providers/sandbox.adapter';

const PHONE_PREFIX = '+2519701000';
const COMPANY_EKUB = 'Digital Ekub Monthly 5,000';
const api = (p: string) => `/api/v1${p}`;
const idem = () => ({ 'Idempotency-Key': randomUUID() });

const PEOPLE: Array<[given: string, father: string]> = [
  ['Selam', 'Tesfaye'], // 0: organizer (Professional plan) — sign in as her to see everything
  ['Dawit', 'Alemu'],
  ['Hana', 'Girma'],
  ['Yonas', 'Bekele'],
  ['Meron', 'Haile'],
  ['Abel', 'Tadesse'],
  ['Liya', 'Mekonnen'],
  ['Kebede', 'Wolde'],
  ['Tigist', 'Assefa'],
  ['Biruk', 'Negash'],
  ['Feven', 'Desta'],
  ['Natnael', 'Ayele'],
];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const phone = (i: number) => `${PHONE_PREFIX}${String(i).padStart(2, '0')}`;
const national = (i: number) => `0${phone(i).slice(4)}`;

/** Addis Ababa date `days` from today (YYYY-MM-DD). */
function addisDate(days: number): string {
  const d = new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function rules(overrides: Record<string, unknown> = {}) {
  return {
    contributionAmount: '1000.00',
    frequency: 'WEEKLY',
    maxMembers: 4,
    startDate: addisDate(7),
    deadline: { offsetDays: 2, localTime: '18:00' },
    gracePeriodHours: 24,
    defaultAfterDays: 14,
    payoutOffsetDays: 1,
    payoutAllocationMethod: 'PREDETERMINED_ROTATION',
    contributionCollector: 'RECIPIENT_DIRECT',
    shortfallPolicy: 'BLOCK_UNTIL_SETTLED',
    lateFee: { type: 'NONE' },
    minKycLevel: 'L1_BASIC',
    requiresJoinApproval: false,
    membershipRequirements: { minAge: 18 },
    cancellationPolicy: { notes: 'Can be cancelled before it starts.' },
    exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' },
    agreement: {
      locale: 'en',
      text: 'Each member pays the agreed amount before every deadline and receives the pool once, in the agreed order.',
    },
    ...overrides,
  };
}

interface Res {
  status: number;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
function expect(res: Res, status: number, what: string): Res {
  if (res.status !== status) {
    // Problem details only: they never carry secrets.
    throw new Error(
      `${what}: expected ${status}, got ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  }
  return res;
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Environment provided by the shell.
  }
  // Public and company-run Ekubs are switched on for this process only, as in the e2e tests.
  const config = loadConfig({
    ...process.env,
    PUBLIC_EKUB_ENABLED: 'true',
    CUSTODY_ENABLED: 'true',
    CUSTODY_AUTHORISATION_REF: process.env.CUSTODY_AUTHORISATION_REF || 'DEV-DEMO-ONLY',
  });
  if (config.NODE_ENV !== 'development') throw new Error('demo:seed runs only with NODE_ENV=development');
  const out = arg('out');
  if (!out) throw new Error('give --out <file> for the demo sign-in details (for example .env.demo)');
  const pin = process.env.DEMO_PIN || String(randomInt(100_000, 1_000_000));
  if (!/^\d{6}$/.test(pin)) throw new Error('DEMO_PIN must be 6 digits');

  const quiet = new Writable({ write: (_c, _e, cb) => cb() });
  const app = await NestFactory.create(AppModule.forRoot({ config, logStream: quiet }), {
    logger: false,
    abortOnError: false,
    rawBody: true,
  });
  configureApp(app);
  await app.init();
  const http = request(app.getHttpServer());
  const prisma = app.get(PrismaService);
  const redis = app.get<Redis>(REDIS_CACHE);
  const staffIds: string[] = [];

  try {
    // ------------------------------------------------------------------ guard: done once
    // Every step below skips what is already there, so an interrupted run can be resumed.
    if (await prisma.ekubGroup.findFirst({ where: { name: COMPANY_EKUB, managedByPlatform: true } })) {
      console.log('demo data is already there; nothing to do');
      return;
    }
    // Sign-in limits are per phone and per IP; the seed signs in many people from one address.
    for (const pattern of ['rl:*']) {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 500);
        if (keys.length) await redis.del(...keys);
        cursor = next;
      } while (cursor !== '0');
    }

    // ------------------------------------------------------------------ staff (throwaway)
    const cipher = app.get(FieldCipher);
    const hasher = new SecretHasher();
    async function staff(roleKey: string): Promise<{ token: string }> {
      const email = `demo-seed-${roleKey.toLowerCase()}-${randomUUID().slice(0, 8)}@demo.local`;
      const password = `pw-${randomUUID()}`;
      const totpSecret = authenticator.generateSecret(20);
      const role = await prisma.role.findUniqueOrThrow({ where: { key: roleKey } });
      const user = await prisma.user.create({
        data: { kind: 'STAFF', email, status: 'ACTIVE', preferredLocale: 'en' },
      });
      staffIds.push(user.id);
      await prisma.userCredential.create({
        data: {
          userId: user.id,
          passwordHash: await hasher.hash(password),
          totpSecretEnc: cipher.encrypt(totpSecret, totpAad(user.id)),
        },
      });
      await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
      const res = expect(
        await http
          .post(api('/admin/auth/login'))
          .send({ email, password, totp: authenticator.generate(totpSecret) }),
        200,
        `staff ${roleKey} login`,
      );
      return { token: res.body.accessToken as string };
    }
    const admin = await staff('SUPER_ADMIN');
    const approver = await staff('FINANCE_APPROVER');
    const operator = await staff('FINANCE_OPERATOR');
    const compliance = await staff('COMPLIANCE_OFFICER');
    const as = (s: { token: string }) => ({ Authorization: `Bearer ${s.token}`, ...idem() });
    const approve = async (id: string) =>
      expect(
        await http
          .post(api(`/admin/approval-requests/${id}/decide`))
          .set(as(approver))
          .send({ decision: 'APPROVE', note: 'Checked (demo data)' }),
        200,
        'second approval',
      );

    // ------------------------------------------------------------------ customers
    const pinHash = await hasher.hash(pin);
    const customerRole = await prisma.role.findUniqueOrThrow({ where: { key: 'CUSTOMER' } });
    const now = new Date();
    interface Person {
      i: number;
      id: string;
      name: string;
      token: string;
      auth: Record<string, string>;
    }
    const people: Person[] = [];
    for (const [i, [given, father]] of PEOPLE.entries()) {
      const user = await prisma.user.upsert({
        where: { phoneE164: phone(i) },
        update: {
          status: 'ACTIVE',
          credential: { update: { pinHash, failedPinAttempts: 0, pinLockedUntil: null } },
        },
        create: {
          kind: 'CUSTOMER',
          phoneE164: phone(i),
          status: 'ACTIVE',
          kycLevel: i === 0 ? 'L2_VERIFIED' : i % 3 === 0 ? 'L2_VERIFIED' : 'L1_BASIC',
          preferredLocale: i % 4 === 1 ? 'am' : 'en',
          phoneVerifiedAt: now,
          termsVersion: config.CURRENT_TERMS_VERSION,
          privacyVersion: config.CURRENT_PRIVACY_VERSION,
          termsAcceptedAt: now,
          credential: { create: { pinHash, pinSetAt: now } },
          roles: { create: { roleId: customerRole.id } },
          profile: {
            create: {
              givenName: given,
              fatherName: father,
              dateOfBirth: new Date(`${1980 + (i % 20)}-0${1 + (i % 9)}-1${i % 9}`),
            },
          },
          devices: { create: { installationId: `demo-device-${i}`, platform: 'WEB', trustedAt: now } },
        },
      });
      const login = expect(
        await http.post(api('/auth/login')).send({
          phone: national(i),
          pin,
          device: {
            installationId: `demo-device-${i}`,
            platform: 'WEB',
            model: 'Demo browser',
            appVersion: '1.0.0',
          },
        }),
        200,
        `customer ${i} login`,
      );
      const token = login.body.tokens.accessToken as string;
      people.push({
        i,
        id: user.id,
        name: `${given} ${father}`,
        token,
        auth: { Authorization: `Bearer ${token}` },
      });
    }
    const [selam, ...others] = people as [Person, ...Person[]];
    const p = (i: number) => people[i]!;
    const organizerRole = await prisma.role.findUniqueOrThrow({ where: { key: 'ORGANIZER' } });
    if (!(await prisma.userRole.findFirst({ where: { userId: selam.id, roleId: organizerRole.id } })))
      await prisma.userRole.create({ data: { userId: selam.id, roleId: organizerRole.id } });
    const stepUp = async (u: Person) =>
      expect(await http.post(api('/auth/step-up')).set(u.auth).send({ pin }), 200, 'step-up');

    // ------------------------------------------------------------------ plans, price, company account
    const plan = async (code: string, name: string, tier: string, price: string, limits: object) =>
      (await prisma.subscriptionPlan.findFirst({ where: { code }, select: { id: true } })) ??
      (expect(
        await http
          .post(api('/admin/plans'))
          .set(as(operator))
          .send({ code, name, tier, billingInterval: 'MONTHLY', price, limits }),
        201,
        `plan ${code}`,
      ).body as { id: string });
    const professional = await plan('PROFESSIONAL', 'Professional', 'PROFESSIONAL', '299.00', {
      maxActiveGroups: 10,
      maxMembersPerGroup: 100,
      publicGroups: true,
    });
    await plan('PREMIUM', 'Premium', 'PREMIUM', '799.00', {
      maxActiveGroups: 50,
      maxMembersPerGroup: 500,
      publicGroups: true,
    });

    if (!(await prisma.feeSchedule.findFirst({ where: { code: 'FEATURED_LISTING', status: 'ACTIVE' } }))) {
      const featuredPrice = expect(
        await http
          .post(api('/admin/fee-schedules'))
          .set(as(admin))
          .send({
            code: 'FEATURED_LISTING',
            kind: 'FEATURED_LISTING',
            calculation: 'FIXED',
            fixedAmount: '50.00',
            bearer: 'PAYER',
            disclosureText: {
              en: '50 ETB a day, shown first on Discover',
              am: 'በቀን 50 ብር፣ በማግኛ ገጹ ላይ መጀመሪያ ይታያል',
            },
            effectiveFrom: new Date(Date.now() - 60_000).toISOString(),
          }),
        201,
        'featured price',
      );
      const submitted = expect(
        await http
          .post(api(`/admin/fee-schedules/${featuredPrice.body.id}/submit`))
          .set(as(admin))
          .send({ legalApprovalRef: 'DEMO-LEGAL-001', reason: 'Featured listing price (demo data)' }),
        200,
        'submit featured price',
      );
      await approve(submitted.body.approvalId);
    }

    let companyAccountId = (
      await prisma.companyAccount.findFirst({
        where: { accountHolderName: 'Digital Ekub PLC', status: 'ACTIVE' },
        select: { id: true },
      })
    )?.id;
    if (!companyAccountId) {
      const companyAccount = expect(
        await http.post(api('/admin/company-accounts')).set(as(admin)).send({
          providerCode: 'TELEBIRR',
          accountNumber: '0970199001',
          accountHolderName: 'Digital Ekub PLC',
          reason: 'Collection account (demo data)',
        }),
        201,
        'company account',
      );
      await approve(companyAccount.body.approvalRequestId);
      companyAccountId = companyAccount.body.id as string;
    }

    // Selam pays for Professional with the sandbox provider (a real verified payment, ledger booked).
    if (!(await prisma.subscription.findFirst({ where: { userId: selam.id, status: 'ACTIVE' } }))) {
      const sub = expect(
        await http
          .post(api('/subscriptions'))
          .set(selam.auth)
          .set(idem())
          .send({ planId: professional.id, providerCode: 'SANDBOX', payerAccount: '+251970100000' }),
        202,
        'subscribe',
      );
      const payment = await prisma.paymentTransaction.findUniqueOrThrow({
        where: { id: sub.body.payment.paymentId },
      });
      for (const d of await app.get(SandboxPaymentAdapter).webhooksFor(payment.reference, {})) {
        await http
          .post(api('/payments/webhooks/SANDBOX'))
          .set(d.headers)
          .set('Content-Type', 'application/json')
          .send(d.body);
      }
      for (const h of await prisma.paymentWebhook.findMany({
        where: { paymentTransactionId: payment.id, status: 'RECEIVED' },
      })) {
        await app.get(WebhooksService).process(h.id);
      }
    }

    // Selam's receiving account (the cooldown is skipped for demo data).
    let accountId = (
      await prisma.payoutAccount.findFirst({
        where: { userId: selam.id, status: 'ACTIVE' },
        select: { id: true },
      })
    )?.id;
    if (!accountId) {
      await stepUp(selam);
      const account = expect(
        await http.post(api('/users/me/payout-accounts')).set(selam.auth).set(idem()).send({
          providerCode: 'TELEBIRR',
          accountIdentifier: '0970100000',
          accountHolderName: 'Selam Tesfaye',
          makeDefault: true,
        }),
        201,
        'payout account',
      );
      await prisma.payoutAccount.update({
        where: { id: account.body.id },
        data: { status: 'ACTIVE', cooldownUntil: new Date(Date.now() - 60_000) },
      });
      accountId = account.body.id as string;
    }

    // ------------------------------------------------------------------ Ekub helpers
    async function create(
      owner: Person,
      body: { name: string; visibility?: string; rules: object; goal?: object; description?: string },
    ) {
      const found = await prisma.ekubGroup.findFirst({
        where: { name: body.name, organizerId: owner.id, status: { not: 'CANCELLED' } },
        select: { id: true, status: true },
      });
      if (found) {
        const view = expect(await http.get(api(`/ekubs/${found.id}`)).set(owner.auth), 200, 'read Ekub');
        return {
          id: found.id,
          hash: view.body.rules.agreement.hash as string,
          existed: true,
          status: found.status as string,
        };
      }
      const res = expect(
        await http
          .post(api('/ekubs'))
          .set(owner.auth)
          .set(idem())
          .send({ visibility: 'PRIVATE', operatingMode: 'TRACKING', ...body }),
        201,
        `create ${body.name}`,
      );
      const id = res.body.id as string;
      const hash = res.body.rules.agreement.hash as string;
      expect(await http.post(api(`/ekubs/${id}/submit`)).set(owner.auth), 200, `submit ${body.name}`);
      const status = (await prisma.ekubGroup.findUniqueOrThrow({ where: { id } })).status as string;
      return { id, hash, existed: false, status };
    }
    const confirm = async (u: Person, g: { id: string; hash: string }) =>
      expect(
        await http
          .post(api(`/ekubs/${g.id}/members/me/confirm`))
          .set(u.auth)
          .send({ agreementHash: g.hash }),
        200,
        `confirm ${u.name}`,
      );
    async function invite(owner: Person, g: { id: string }) {
      return expect(
        await http
          .post(api(`/ekubs/${g.id}/invitations`))
          .set(owner.auth)
          .set(idem())
          .send({ channel: 'CODE', maxUses: 20 }),
        201,
        'invite',
      ).body.code as string;
    }
    const join = async (u: Person, code: string, g: { hash: string }) =>
      expect(
        await http
          .post(api('/invitations/accept'))
          .set(u.auth)
          .set(idem())
          .send({ code, agreementHash: g.hash }),
        201,
        `join ${u.name}`,
      );
    async function start(owner: Person, g: { id: string }) {
      expect(
        await http
          .post(api(`/ekubs/${g.id}/activate`))
          .set(owner.auth)
          .set(idem()),
        200,
        'activate',
      );
      const round = await prisma.round.findFirstOrThrow({ where: { groupId: g.id, roundNumber: 1 } });
      await prisma.round.update({
        where: { id: round.id },
        data: { startsAt: new Date(Date.now() - 60_000) },
      });
      await app.get(RoundsService).openDueRounds();
      return round.id;
    }
    const obligation = (roundId: string, u: Person) =>
      prisma.contributionObligation.findFirstOrThrow({ where: { roundId, membership: { userId: u.id } } });
    let txnSeq = 0;
    const txn = () => `DEMO${Date.now() % 1_000_000}${++txnSeq}`;

    // ------------------------------------------------------------------ 1. running Ekub, mixed turns
    const merkato = await create(selam, {
      name: 'Merkato Traders Weekly',
      rules: rules({
        maxMembers: 5,
        contributionAmount: '2000.00',
        contributionCollector: 'ORGANIZER',
        payTo: { payoutAccountId: accountId },
      }),
    });
    if (!merkato.existed) {
      await confirm(selam, merkato);
      const merkatoCode = await invite(selam, merkato);
      for (const u of [p(1), p(2), p(3), p(4)]) await join(u, merkatoCode, merkato);
      const merkatoRound = await start(selam, merkato);
      const transfer = async (u: Person) =>
        expect(
          await http
            .post(api(`/contributions/${(await obligation(merkatoRound, u)).id}/off-platform`))
            .set(u.auth)
            .set(idem())
            .send({
              providerCode: 'TELEBIRR',
              amount: '2000.00',
              externalReference: txn(),
              paidAt: new Date().toISOString(),
            }),
          201,
          `transfer ${u.name}`,
        ).body.id as string;
      // Dawit and Hana paid and Selam confirmed; Yonas's transfer waits for Selam's check; Meron is due.
      for (const u of [p(1), p(2)]) {
        const record = await transfer(u);
        expect(
          await http
            .post(api(`/contribution-records/${record}/attest`))
            .set(selam.auth)
            .set(idem())
            .send({ decision: 'CONFIRM' }),
          200,
          `confirm transfer ${u.name}`,
        );
      }
      await transfer(p(3));
      // Hana keeps her own goal inside this Ekub.
      expect(
        await http
          .put(api(`/ekubs/${merkato.id}/members/me/goal`))
          .set(p(2).auth)
          .send({ name: 'A sewing machine for the shop', amount: '12000.00' }),
        200,
        'member goal',
      );
      // Meron asks Dawit to swap turns (waits for Dawit's answer).
      const membership = async (g: { id: string }, u: Person) =>
        prisma.membership.findFirstOrThrow({ where: { groupId: g.id, userId: u.id } });
      expect(
        await http
          .post(api(`/ekubs/${merkato.id}/swaps`))
          .set(p(4).auth)
          .set(idem())
          .send({
            counterpartMembershipId: (await membership(merkato, p(1))).id,
            note: 'School fees are due next week; could we swap turns?',
          }),
        201,
        'swap request',
      );
    }

    // ------------------------------------------------------------------ 2. random draw, ready to draw
    const family = await create(selam, {
      name: 'Family Draw Ekub',
      rules: rules({ maxMembers: 4, contributionAmount: '500.00', payoutAllocationMethod: 'RANDOM_DRAW' }),
    });
    if (!family.existed) {
      await confirm(selam, family);
      const familyCode = await invite(selam, family);
      for (const u of [p(5), p(6), p(7)]) await join(u, familyCode, family);
    }

    // ------------------------------------------------------------------ 3. goal Ekub, recruiting
    const wedding = await create(selam, {
      name: 'Wedding Savings Circle',
      rules: rules({ maxMembers: 6, contributionAmount: '1500.00', frequency: 'MONTHLY' }),
      goal: { name: 'Wedding in Meskerem', amount: '60000.00' },
    });
    if (!wedding.existed) {
      await confirm(selam, wedding);
      const weddingCode = await invite(selam, wedding);
      for (const u of [p(8), p(9)]) await join(u, weddingCode, wedding);
    }

    // ------------------------------------------------------------------ 4. public Ekubs on Discover
    async function listed(name: string, description: string, amount: string) {
      const g = await create(selam, {
        name,
        description,
        visibility: 'PUBLIC',
        rules: rules({ maxMembers: 10, contributionAmount: amount, requiresJoinApproval: true }),
      });
      if (g.existed && g.status !== 'PENDING_REVIEW') return g;
      // A public Ekub is checked by staff before the organizer confirms and recruiting opens.
      const verified = await http
        .post(api(`/admin/groups/${g.id}/verify`))
        .set({ Authorization: `Bearer ${compliance.token}` })
        .send({});
      if (verified.status !== 204) expect(verified, 204, `verify ${name}`);
      await confirm(selam, g);
      return g;
    }
    const bole = await listed('Bole Savers Monthly', 'Open to verified members in Addis Ababa.', '3000.00');
    const piassa = await listed('Piassa Shop Owners', 'For shop owners around Piassa; weekly.', '1000.00');
    await app.get(DiscoveryService).refresh();
    async function feature(g: { id: string }, days: number): Promise<string | null> {
      if (await prisma.featuredListing.findFirst({ where: { groupId: g.id } })) return null;
      const res = expect(
        await http
          .post(api(`/ekubs/${g.id}/featured`))
          .set(selam.auth)
          .set(idem())
          .send({ days }),
        201,
        'feature',
      );
      const listing = res.body.listing as { id: string; amount: { amount: string } };
      return expect(
        await http.post(api('/manual-payments')).set(selam.auth).set(idem()).send({
          companyAccountId,
          paidAt: new Date().toISOString(),
          purpose: 'FEATURED_LISTING',
          targetId: listing.id,
          amount: listing.amount.amount,
          externalReference: txn(),
        }),
        201,
        'report featured transfer',
      ).body.id as string;
    }
    // Bole: staff checked the transfer, so it is featured. Piassa: the transfer waits for staff.
    const bolePayment = await feature(bole, 7);
    if (bolePayment)
      expect(
        await http
          .post(api(`/admin/manual-payments/${bolePayment}/decision`))
          .set(as(operator))
          .send({ decision: 'APPROVE' }),
        200,
        'approve featured transfer',
      );
    await feature(piassa, 3);
    async function apply(u: Person, g: { id: string; hash: string }) {
      if (await prisma.membershipApplication.findFirst({ where: { groupId: g.id, applicantId: u.id } }))
        return;
      expect(
        await http
          .post(api(`/ekubs/${g.id}/applications`))
          .set(u.auth)
          .set(idem())
          .send({ agreementHash: g.hash }),
        201,
        `apply ${u.name}`,
      );
    }
    // Two people ask to join Bole (Selam decides).
    for (const u of [p(10), p(11)]) await apply(u, bole);

    // ------------------------------------------------------------------ 5. company-run Ekub
    const company = expect(
      await http
        .post(api('/admin/company-ekubs'))
        .set(as(admin))
        .send({
          name: COMPANY_EKUB,
          description: 'Run by Digital Ekub. Staff check every member.',
          rules: rules({ maxMembers: 12, contributionAmount: '5000.00', frequency: 'MONTHLY' }),
        }),
      201,
      'company Ekub',
    );
    expect(
      await http.post(api(`/admin/company-ekubs/${company.body.id}/publish`)).set(as(compliance)),
      200,
      'publish company Ekub',
    );
    for (const u of [p(3), p(6), p(9)])
      await apply(u, { id: company.body.id, hash: company.body.rules.agreement.hash });
    await app.get(DiscoveryService).refresh();

    writeFileSync(
      out,
      [
        '# Demo customers (development only). Sign in on the website or app with any of these numbers.',
        `DEMO_ORGANIZER_PHONE=${national(0)}`,
        `DEMO_MEMBER_PHONES=${others.map((u) => national(u.i)).join(',')}`,
        `DEMO_PIN=${pin}`,
        '',
      ].join('\n'),
      { mode: 0o600 },
    );
    console.log(
      `demo data ready: ${people.length} customers (${national(0)}…${national(people.length - 1)}), ` +
        '7 Ekubs, plans, featured price and a company account; sign-in details in ' +
        out,
    );
  } finally {
    // The throwaway staff accounts cannot be used after the seed.
    if (staffIds.length) {
      await prisma.user.updateMany({ where: { id: { in: staffIds } }, data: { status: 'SUSPENDED' } });
      await prisma.session.updateMany({
        where: { userId: { in: staffIds }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message || err.stack || err.name : err);
  process.exit(1);
});
