import { randomUUID } from 'node:crypto';
import type { Response } from 'supertest';
import { ADDIS_ABABA_TZ } from '../../src/common/time/clock';
import { addDaysToDate, utcToZonedDate } from '../../src/modules/ekub/domain/schedule';
import { bearer, createStaff, GOOD_PIN, registerUser, RegisteredUser, TestApp } from './test-app';

export const AGREEMENT_TEXT =
  'Each member pays the agreed contribution before every deadline and receives the pool once, in the agreed order.';

/** A date `days` after today in Addis Ababa (YYYY-MM-DD). */
export function addisDate(days: number): string {
  return addDaysToDate(utcToZonedDate(new Date(), ADDIS_ABABA_TZ), days);
}

export function rulesInput(overrides: Record<string, unknown> = {}) {
  return {
    contributionAmount: '1000.00',
    frequency: 'WEEKLY',
    maxMembers: 3,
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
    cancellationPolicy: { notes: 'Cancelled before activation only.' },
    exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' },
    agreement: { locale: 'en', text: AGREEMENT_TEXT },
    ...overrides,
  };
}

export const idem = () => ({ 'Idempotency-Key': randomUUID() });

let nameSeq = 0;

/** Profile + KYC level written directly: the KYC flow itself is covered by its own tests. */
export async function verifyUser(t: TestApp, userId: string, level: 'L1_BASIC' | 'L2_VERIFIED' = 'L1_BASIC') {
  nameSeq++;
  await t.prisma.userProfile.upsert({
    where: { userId },
    create: {
      userId,
      givenName: `Abebe${nameSeq}`,
      fatherName: 'Kebede',
      dateOfBirth: new Date('1990-05-01'),
    },
    update: {},
  });
  await t.prisma.user.update({ where: { id: userId }, data: { kycLevel: level } });
}

export async function verifiedUser(
  t: TestApp,
  level: 'L1_BASIC' | 'L2_VERIFIED' = 'L1_BASIC',
): Promise<RegisteredUser> {
  const u = await registerUser(t);
  await verifyUser(t, u.userId, level);
  return u;
}

export async function grantRole(t: TestApp, userId: string, roleKey: string) {
  const role = await t.prisma.role.findUniqueOrThrow({ where: { key: roleKey } });
  await t.prisma.userRole.create({ data: { userId, roleId: role.id } });
}

/** An ORGANIZER with L2 and an active professional plan: what a public group requires. */
export async function publicOrganizer(t: TestApp): Promise<RegisteredUser> {
  const u = await verifiedUser(t, 'L2_VERIFIED');
  await grantRole(t, u.userId, 'ORGANIZER');
  const plan = await t.prisma.subscriptionPlan.upsert({
    where: { code_version: { code: 'TEST_PROFESSIONAL', version: 1 } },
    create: {
      code: 'TEST_PROFESSIONAL',
      version: 1,
      name: 'Professional (test)',
      tier: 'PROFESSIONAL',
      billingInterval: 'MONTHLY',
      price: 50_000n,
      limits: { maxActiveGroups: 10, maxMembersPerGroup: 100, publicGroups: true },
    },
    update: {},
  });
  const now = new Date();
  await t.prisma.subscription.create({
    data: {
      userId: u.userId,
      planId: plan.id,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000),
    },
  });
  return u;
}

/**
 * A paid plan with no limits of its own (so the FREE tier's numbers still apply): what an organizer
 * needs for an Ekub whose members pay them or each winner. Does nothing if they already have one.
 */
/** Reads the organizer agreement at the current rate and accepts it, as the app does before a company Ekub. */
export async function acceptOrganizerAgreement(t: TestApp, u: RegisteredUser): Promise<string> {
  const current = await t.http
    .get('/api/v1/users/me/organizer-agreement')
    .set(bearer(u.accessToken))
    .expect(200);
  if (!current.body.accepted) {
    await t.http
      .post('/api/v1/users/me/organizer-agreement/accept')
      .set(bearer(u.accessToken))
      .send({ textHash: current.body.textHash, locale: 'en' })
      .expect(200);
  }
  return current.body.textHash as string;
}

export async function paidPlan(t: TestApp, userId: string): Promise<void> {
  const live = await t.prisma.subscription.findFirst({
    where: { userId, status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } },
  });
  if (live) return;
  const plan = await t.prisma.subscriptionPlan.upsert({
    where: { code_version: { code: 'TEST_BASIC', version: 1 } },
    create: {
      code: 'TEST_BASIC',
      version: 1,
      name: 'Basic (test)',
      tier: 'PREMIUM',
      billingInterval: 'MONTHLY',
      price: 10_000n,
      limits: {},
    },
    update: {},
  });
  const now = new Date();
  await t.prisma.subscription.create({
    data: {
      userId,
      planId: plan.id,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000),
    },
  });
}

/** Ends the plan paidPlan gave, for a test that then sets up a subscription of its own. */
export async function dropPaidPlan(t: TestApp, userId: string): Promise<void> {
  await t.prisma.subscription.updateMany({
    where: { userId, plan: { code: 'TEST_BASIC' }, status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });
}

export async function stepUp(t: TestApp, u: RegisteredUser) {
  await t.http.post('/api/v1/auth/step-up').set(bearer(u.accessToken)).send({ pin: GOOD_PIN }).expect(200);
}

export interface Group {
  id: string;
  hash: string;
  organizer: RegisteredUser;
  body: Response['body'];
}

/**
 * Members of a public Ekub pay the Digital Ekub account: an approved company account must exist
 * (made once, through the two-admin flow) and the app must run with custody on.
 */
export async function companyAccountReady(t: TestApp): Promise<void> {
  if (await t.prisma.companyAccount.count({ where: { status: 'ACTIVE' } })) return;
  const admin = await createStaff(t, 'SUPER_ADMIN');
  const approver = await createStaff(t, 'FINANCE_APPROVER');
  const acc = await t.http
    .post('/api/v1/admin/company-accounts')
    .set(bearer(admin.accessToken))
    .set(idem())
    .send({
      providerCode: 'TELEBIRR',
      accountNumber: `09${String(Date.now()).slice(-8)}`,
      accountHolderName: 'Digital Ekub PLC',
      reason: 'Collection account',
    });
  if (acc.status !== 201) throw new Error(`company account failed: ${acc.status} ${JSON.stringify(acc.body)}`);
  const ok = await t.http
    .post(`/api/v1/admin/approval-requests/${acc.body.approvalRequestId}/decide`)
    .set(bearer(approver.accessToken))
    .set(idem())
    .send({ decision: 'APPROVE', note: 'Checked' });
  if (ok.status !== 200) throw new Error(`approve company account failed: ${ok.status}`);
}

export async function createGroup(
  t: TestApp,
  organizer: RegisteredUser,
  opts: {
    rules?: Record<string, unknown>;
    visibility?: 'PRIVATE' | 'PUBLIC';
    name?: string;
    operatingMode?: 'TRACKING' | 'PROVIDER_COLLECTED';
    goal?: { name: string; amount: string };
  } = {},
): Promise<Group> {
  // Public Ekubs pay Digital Ekub only.
  const collector =
    (opts.rules?.contributionCollector as string | undefined) ??
    (opts.visibility === 'PUBLIC' ? 'COMPANY' : 'RECIPIENT_DIRECT');
  if (collector === 'ORGANIZER' || collector === 'RECIPIENT_DIRECT') await paidPlan(t, organizer.userId);
  if (collector === 'COMPANY') {
    await acceptOrganizerAgreement(t, organizer);
    await companyAccountReady(t);
  }
  const res = await t.http
    .post('/api/v1/ekubs')
    .set(bearer(organizer.accessToken))
    .set(idem())
    .send({
      name: opts.name ?? `Merkato Ekub ${randomUUID().slice(0, 6)}`,
      visibility: opts.visibility ?? 'PRIVATE',
      operatingMode: opts.operatingMode ?? 'TRACKING',
      rules: rulesInput({ contributionCollector: collector, ...opts.rules }),
      ...(opts.goal && { goal: opts.goal }),
    });
  if (res.status !== 201) throw new Error(`create group failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { id: res.body.id, hash: res.body.rules.agreement.hash, organizer, body: res.body };
}

export async function getGroup(t: TestApp, u: RegisteredUser, id: string) {
  return (await t.http.get(`/api/v1/ekubs/${id}`).set(bearer(u.accessToken)).expect(200)).body;
}

export async function submit(t: TestApp, g: Group) {
  await t.http.post(`/api/v1/ekubs/${g.id}/submit`).set(bearer(g.organizer.accessToken)).expect(200);
}

export async function codeInvite(t: TestApp, g: Group, maxUses = 10): Promise<string> {
  const res = await t.http
    .post(`/api/v1/ekubs/${g.id}/invitations`)
    .set(bearer(g.organizer.accessToken))
    .set(idem())
    .send({ channel: 'CODE', maxUses })
    .expect(201);
  return res.body.code;
}

export async function accept(
  t: TestApp,
  u: RegisteredUser,
  secret: { code?: string; token?: string },
  hash: string,
) {
  return t.http
    .post('/api/v1/invitations/accept')
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ ...secret, agreementHash: hash });
}

export async function confirm(t: TestApp, u: RegisteredUser, groupId: string, hash: string) {
  return t.http
    .post(`/api/v1/ekubs/${groupId}/members/me/confirm`)
    .set(bearer(u.accessToken))
    .send({ agreementHash: hash });
}

/**
 * A private group with `rules.maxMembers` confirmed members (READY), positions in join order.
 * Returns the group and its members, organizer first.
 */
export async function readyGroup(
  t: TestApp,
  opts: {
    rules?: Record<string, unknown>;
    operatingMode?: 'TRACKING' | 'PROVIDER_COLLECTED';
    organizer?: RegisteredUser;
  } = {},
) {
  const organizer = opts.organizer ?? (await verifiedUser(t));
  const g = await createGroup(t, organizer, { rules: opts.rules, operatingMode: opts.operatingMode });
  await submit(t, g);
  await confirm(t, organizer, g.id, g.hash).then((r) => expectStatus(r, 200));
  const code = await codeInvite(t, g);
  const members = [organizer];
  const max = Number((opts.rules?.maxMembers as number | undefined) ?? 3);
  for (let i = 1; i < max; i++) {
    const m = await verifiedUser(t);
    await accept(t, m, { code }, g.hash).then((r) => expectStatus(r, 201));
    members.push(m);
  }
  return { g, members };
}

export function expectStatus<T extends { status: number; body: unknown }>(res: T, status: number): T {
  if (res.status !== status)
    throw new Error(`expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res;
}
