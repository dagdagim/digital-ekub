/**
 * Who may run which kind of Ekub (decided 2026-12-31):
 * - members pay the organizer or each winner directly → the organizer needs a paid plan;
 * - members pay Digital Ekub's account → no plan, but the organizer first accepts a written
 *   agreement naming the commission (the PAYOUT_SERVICE_FEE schedule staff set), and accepts again
 *   whenever that rate changes.
 */
import { randomUUID } from 'node:crypto';
import {
  acceptOrganizerAgreement,
  createGroup,
  expectStatus,
  getGroup,
  idem,
  paidPlan,
  rulesInput,
  verifiedUser,
} from '../helpers/ekub';
import { activePayoutAccount, api, CUSTODY_ENV } from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  RegisteredUser,
  resetRateLimits,
  StaffUser,
  TestApp,
} from '../helpers/test-app';

let t: TestApp;
let admin: StaffUser;
let approver: StaffUser;

beforeAll(async () => {
  t = await createTestApp({ ...CUSTODY_ENV });
  admin = await createStaff(t, 'SUPER_ADMIN');
  approver = await createStaff(t, 'FINANCE_APPROVER');
  await activeCompanyAccount();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const as = (s: StaffUser) => ({ ...bearer(s.accessToken), ...idem() });
const decide = (s: StaffUser, approvalId: string) =>
  t.http
    .post(api(`/admin/approval-requests/${approvalId}/decide`))
    .set(as(s))
    .send({ decision: 'APPROVE', note: 'Checked' });

async function activeCompanyAccount() {
  const created = expectStatus(
    await t.http
      .post(api('/admin/company-accounts'))
      .set(as(admin))
      .send({
        providerCode: 'TELEBIRR',
        accountNumber: `09${String(Date.now()).slice(-8)}`,
        accountHolderName: 'Digital Ekub PLC',
        reason: 'Collection account',
      }),
    201,
  );
  expectStatus(await decide(approver, created.body.approvalRequestId), 200);
}

/** Staff set the commission: a PAYOUT_SERVICE_FEE schedule, live after a second approver. */
async function commission(basisPoints: number, planCode?: string) {
  const draft = expectStatus(
    await t.http
      .post(api('/admin/fee-schedules'))
      .set(as(admin))
      .send({
        code: `PAYOUT_SERVICE_FEE_${planCode ?? 'ALL'}_${Date.now()}`,
        kind: 'PAYOUT_SERVICE_FEE',
        calculation: 'BASIS_POINTS',
        basisPoints,
        bearer: 'RECIPIENT',
        ...(planCode && { planCode }),
        disclosureText: { en: 'Service fee on each payout', am: 'Service fee on each payout' },
        effectiveFrom: new Date(Date.now() - 60_000).toISOString(),
      }),
    201,
  );
  const submitted = expectStatus(
    await t.http
      .post(api(`/admin/fee-schedules/${draft.body.id}/submit`))
      .set(as(admin))
      .send({ legalApprovalRef: 'LEGAL-2026-031', reason: 'Approved pricing' }),
    200,
  );
  expectStatus(await decide(approver, submitted.body.approvalId), 200);
}

const create = (u: RegisteredUser, rules: Record<string, unknown>) =>
  t.http
    .post(api('/ekubs'))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({
      name: 'Collector check',
      visibility: 'PRIVATE',
      operatingMode: 'TRACKING',
      rules: rulesInput(rules),
    });

const agreement = (u: RegisteredUser) =>
  t.http.get(api('/users/me/organizer-agreement')).set(bearer(u.accessToken)).expect(200);

describe('own-account Ekubs need a paid plan', () => {
  it('a free organizer is told to subscribe; with a plan the same Ekub is created', async () => {
    const organizer = await verifiedUser(t);
    const direct = await create(organizer, { contributionCollector: 'RECIPIENT_DIRECT' });
    expect(direct.status).toBe(403);
    expect(direct.body).toMatchObject({
      code: 'SUBSCRIPTION_REQUIRED',
      contributionCollector: 'RECIPIENT_DIRECT',
    });

    const accountId = await activePayoutAccount(t, organizer);
    const own = await create(organizer, {
      contributionCollector: 'ORGANIZER',
      payTo: { payoutAccountId: accountId },
    });
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('SUBSCRIPTION_REQUIRED');

    const caps = await t.http.get(api('/users/me')).set(bearer(organizer.accessToken)).expect(200);
    expect(caps.body.capabilities).toMatchObject({
      paidPlan: false,
      companyEkubs: true,
      collectedEkubs: true,
    });

    await paidPlan(t, organizer.userId);
    expectStatus(await create(organizer, { contributionCollector: 'RECIPIENT_DIRECT' }), 201);
    const paid = await t.http.get(api('/users/me')).set(bearer(organizer.accessToken)).expect(200);
    expect(paid.body.capabilities.paidPlan).toBe(true);
  });

  it('a form with mistakes gets its field errors before the plan check', async () => {
    const organizer = await verifiedUser(t);
    const res = await create(organizer, { contributionCollector: 'ORGANIZER' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'rules.payTo' })]),
    );
  });
});

describe('company-account Ekubs need the organizer agreement, and no plan', () => {
  it('shows the terms, refuses stale ones, and lets an organizer start once accepted', async () => {
    const organizer = await verifiedUser(t);

    const refused = await create(organizer, { contributionCollector: 'COMPANY' });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('ORGANIZER_AGREEMENT_REQUIRED');
    expect(refused.body.textHash).toMatch(/^[0-9a-f]{64}$/);

    const terms = (await agreement(organizer)).body;
    expect(terms).toMatchObject({ accepted: false, acceptedAt: null, textHash: refused.body.textHash });
    for (const l of ['en', 'am', 'om']) {
      expect(terms.text[l].title.length).toBeGreaterThan(10);
      expect(terms.text[l].clauses).toHaveLength(6);
    }

    const stale = await t.http
      .post(api('/users/me/organizer-agreement/accept'))
      .set(bearer(organizer.accessToken))
      .send({ textHash: '0'.repeat(64), locale: 'am' });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('ORGANIZER_AGREEMENT_OUTDATED');

    const ok = await t.http
      .post(api('/users/me/organizer-agreement/accept'))
      .set(bearer(organizer.accessToken))
      .send({ textHash: terms.textHash, locale: 'am' })
      .expect(200);
    // Accepting the same terms again changes nothing.
    const again = await t.http
      .post(api('/users/me/organizer-agreement/accept'))
      .set(bearer(organizer.accessToken))
      .send({ textHash: terms.textHash, locale: 'en' })
      .expect(200);
    expect(again.body.acceptedAt).toBe(ok.body.acceptedAt);
    expect(await t.prisma.organizerAgreementAcceptance.count({ where: { userId: organizer.userId } })).toBe(
      1,
    );
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'organizer_agreement.accepted', actorId: organizer.userId },
      }),
    ).toBe(1);

    expect((await agreement(organizer)).body).toMatchObject({
      accepted: true,
      changedSinceLastAcceptance: false,
    });
    // A free organizer: the company account needs no plan.
    expectStatus(await create(organizer, { contributionCollector: 'COMPANY' }), 201);
  });

  it('asks again when staff change the commission, and lists every acceptance for staff', async () => {
    const organizer = await verifiedUser(t);
    // The rate in force now: other suites share this database and may have set one already.
    const before = (await agreement(organizer)).body.basisPoints as number;
    expect(before).not.toBe(300);
    await acceptOrganizerAgreement(t, organizer);

    await commission(300);
    const changed = (await agreement(organizer)).body;
    expect(changed).toMatchObject({ accepted: false, changedSinceLastAcceptance: true, basisPoints: 300 });
    expect(changed.text.en.clauses[1]).toContain('3%');
    expect(changed.text.am.clauses[1]).toContain('3%');

    const refused = await create(organizer, { contributionCollector: 'COMPANY' });
    expect(refused.body).toMatchObject({ code: 'ORGANIZER_AGREEMENT_REQUIRED', basisPoints: 300 });

    await acceptOrganizerAgreement(t, organizer);
    const g = expectStatus(await create(organizer, { contributionCollector: 'COMPANY' }), 201);
    expect(g.body.rules.platformFees.payoutServiceFee).toMatchObject({ label: '3%' });

    const list = await t.http
      .get(api(`/admin/organizer-agreements?userId=${organizer.userId}`))
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0]).toMatchObject({ userId: organizer.userId, basisPoints: 300 });
    expect(list.body.data[1]).toMatchObject({ userId: organizer.userId, basisPoints: before });

    // Customers cannot read the staff list.
    const customer = await t.http.get(api('/admin/organizer-agreements')).set(bearer(organizer.accessToken));
    expect([401, 403]).toContain(customer.status);
  });
});

describe('changing who collects on a draft goes through the same checks', () => {
  it('to the company account needs the agreement; to the organizer or winner needs a plan', async () => {
    const paid = await verifiedUser(t);
    const own = await createGroup(t, paid); // RECIPIENT_DIRECT, with a plan
    const view = await getGroup(t, paid, own.id);
    const toCompany = await t.http
      .patch(api(`/ekubs/${own.id}`))
      .set(bearer(paid.accessToken))
      .set('If-Match', view.etag)
      .send({ rules: { contributionCollector: 'COMPANY' } });
    expect(toCompany.status).toBe(403);
    expect(toCompany.body.code).toBe('ORGANIZER_AGREEMENT_REQUIRED');

    const free = await verifiedUser(t);
    const company = await createGroup(t, free, { rules: { contributionCollector: 'COMPANY' } });
    const before = await getGroup(t, free, company.id);
    const toWinner = await t.http
      .patch(api(`/ekubs/${company.id}`))
      .set(bearer(free.accessToken))
      .set('If-Match', before.etag)
      .send({ rules: { contributionCollector: 'RECIPIENT_DIRECT' } });
    expect(toWinner.status).toBe(403);
    expect(toWinner.body.code).toBe('SUBSCRIPTION_REQUIRED');
  });
});

describe('the commission goes down as the plan goes up', () => {
  const newPlan = (code: string, price: bigint) =>
    t.prisma.subscriptionPlan.create({
      data: { code, version: 1, name: code, tier: 'PREMIUM', billingInterval: 'MONTHLY', price, limits: {} },
    });
  /** This organizer on that plan, paid and running (any earlier plan ended). */
  async function onPlan(u: RegisteredUser, planId: string) {
    const now = new Date();
    await t.prisma.subscription.updateMany({
      where: { userId: u.userId, status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    await t.prisma.subscription.create({
      data: {
        userId: u.userId,
        planId,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000),
      },
    });
  }

  it('each plan pays its own rate; without a plan, or a plan without a rate, the general one', async () => {
    const tag = randomUUID().slice(0, 6).toUpperCase();
    const basic = `BASIC_${tag}`;
    const ultra = `ULTRA_${tag}`;
    const plain = `PLAIN_${tag}`;
    const organizer = await verifiedUser(t);
    // The plans exist before staff set their rates.
    const basicPlan = await newPlan(basic, 15_000n);
    const ultraPlan = await newPlan(ultra, 90_000n);
    await onPlan(organizer, basicPlan.id);
    await commission(500); // general: no plan, the highest
    await commission(300, basic);
    await commission(100, ultra);

    // Basic: 3% in the agreement and in the Ekub's rules.
    expect((await agreement(organizer)).body).toMatchObject({ basisPoints: 300, accepted: false });
    await acceptOrganizerAgreement(t, organizer);
    const g = expectStatus(await create(organizer, { contributionCollector: 'COMPANY' }), 201);
    expect(g.body.rules.platformFees.payoutServiceFee).toMatchObject({ label: '3%' });
    const mine = expectStatus(
      await t.http.get(api('/subscriptions/me')).set(bearer(organizer.accessToken)),
      200,
    );
    expect(mine.body.companyCommission).toEqual({ label: '3%', basisPoints: 300 });

    // The plans list shows each plan's rate; a plan without one shows the general rate.
    await newPlan(plain, 20_000n);
    const plans = expectStatus(
      await t.http.get(api('/subscription-plans')).set(bearer(organizer.accessToken)),
      200,
    );
    const rateOf = (code: string) =>
      plans.body.find((p: { code: string }) => p.code === code)?.companyCommission;
    expect(rateOf(basic)).toEqual({ label: '3%', basisPoints: 300 });
    expect(rateOf(ultra)).toEqual({ label: '1%', basisPoints: 100 });
    expect(rateOf(plain)).toEqual({ label: '5%', basisPoints: 500 });

    // Upgraded to Ultra: the lower rate, to accept again before the next Ekub.
    await onPlan(organizer, ultraPlan.id);
    expect((await agreement(organizer)).body).toMatchObject({
      basisPoints: 100,
      accepted: false,
      changedSinceLastAcceptance: true,
    });
    await acceptOrganizerAgreement(t, organizer);
    const cheaper = expectStatus(await create(organizer, { contributionCollector: 'COMPANY' }), 201);
    expect(cheaper.body.rules.platformFees.payoutServiceFee).toMatchObject({ label: '1%' });
    // The first Ekub keeps the 3% its members agreed to.
    const first = await t.http
      .get(api(`/ekubs/${g.body.id}`))
      .set(bearer(organizer.accessToken))
      .expect(200);
    expect(first.body.rules.platformFees.payoutServiceFee).toMatchObject({ label: '3%' });

    // Without a plan: the general rate.
    const free = await verifiedUser(t);
    expect((await agreement(free)).body).toMatchObject({ basisPoints: 500 });
  });

  it('a plan rate is only for the commission, and only for a plan that exists', async () => {
    const draft = (body: Record<string, unknown>) =>
      t.http
        .post(api('/admin/fee-schedules'))
        .set(as(admin))
        .send({
          code: `FEE_${Date.now()}`,
          calculation: 'BASIS_POINTS',
          basisPoints: 100,
          bearer: 'RECIPIENT',
          disclosureText: { en: 'Fee', am: 'Fee' },
          effectiveFrom: new Date().toISOString(),
          ...body,
        });
    const wrongKind = await draft({ kind: 'LATE_FEE_SHARE', planCode: 'BASIC' });
    expect(wrongKind.status).toBe(400);
    expect(JSON.stringify(wrongKind.body.errors)).toContain('only the commission');
    const unknown = await draft({ kind: 'PAYOUT_SERVICE_FEE', planCode: 'NO_SUCH_PLAN' });
    expect(unknown.status).toBe(400);
    expect(JSON.stringify(unknown.body.errors)).toContain('no plan with the code NO_SUCH_PLAN');
  });
});
