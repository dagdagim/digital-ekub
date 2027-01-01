/**
 * Paying Digital Ekub by transfer (no payment API): a featured listing on Discover and a paid plan.
 * The payer reports the transfer; staff approve (revenue booked, listing or plan starts) or reject
 * with a reason the payer sees. One transaction ID backs one payment, contributions included.
 */
import { randomUUID } from 'node:crypto';
import { DiscoveryService } from '../../src/modules/ekub/application/discovery.service';
import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { PlatformAccount } from '../../src/modules/ledger/domain/accounts';
import { createGroup, expectStatus, idem, publicOrganizer, submit, verifiedUser } from '../helpers/ekub';
import { api, CUSTODY_ENV } from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  RegisteredUser,
  resetRateLimits,
  StaffUser,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;
let admin: StaffUser;
let approver: StaffUser;
let operator: StaffUser;
let companyAccountId: string;

const as = (s: StaffUser) => ({ ...bearer(s.accessToken), ...idem() });
const decideApproval = (s: StaffUser, id: string) =>
  t.http
    .post(api(`/admin/approval-requests/${id}/decide`))
    .set(as(s))
    .send({ decision: 'APPROVE', note: 'Checked' });
const balance = async (code: string) => (await t.app.get(LedgerService).balance(code)).santim;
let seq = Date.now() % 1_000_000_000;
const txn = () => `TB${++seq}`;

beforeAll(async () => {
  // Public Ekubs pay the Digital Ekub account, which needs custody on.
  t = await createTestApp(CUSTODY_ENV);
  admin = await createStaff(t, 'SUPER_ADMIN');
  approver = await createStaff(t, 'FINANCE_APPROVER');
  operator = await createStaff(t, 'FINANCE_OPERATOR');
  const acc = expectStatus(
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
  expectStatus(await decideApproval(approver, acc.body.approvalRequestId), 200);
  companyAccountId = acc.body.id;
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

function report(u: RegisteredUser, body: Record<string, unknown>) {
  return t.http
    .post(api('/manual-payments'))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ companyAccountId, paidAt: new Date().toISOString(), ...body });
}
const decide = (id: string, body: Record<string, unknown>, who = operator) =>
  t.http
    .post(api(`/admin/manual-payments/${id}/decision`))
    .set(as(who))
    .send(body);

async function listedGroup() {
  const org = await publicOrganizer(t);
  const g = await createGroup(t, org, {
    visibility: 'PUBLIC',
    rules: { maxMembers: 4, requiresJoinApproval: true },
  });
  await submit(t, g);
  const compliance = await createStaff(t, 'COMPLIANCE_OFFICER');
  await t.http
    .post(api(`/admin/groups/${g.id}/verify`))
    .set(bearer(compliance.accessToken))
    .send({})
    .expect(204);
  await t.app.get(DiscoveryService).refresh();
  return { org, g };
}

describe('featured listings', () => {
  it('is not offered until an admin sets a price', async () => {
    const { org, g } = await listedGroup();
    const view = await t.http
      .get(api(`/ekubs/${g.id}/featured`))
      .set(bearer(org.accessToken))
      .expect(200);
    expect(view.body.price).toBeNull();
    const res = await t.http
      .post(api(`/ekubs/${g.id}/featured`))
      .set(bearer(org.accessToken))
      .set(idem())
      .send({ days: 3 });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('OPERATING_MODE_NOT_AVAILABLE');
  });

  it('organizer pays by transfer; staff reject with a reason, then approve; Discover shows it first', async () => {
    // The admin sets the daily price (fixed amount only), with a second approver.
    const percent = await t.http
      .post(api('/admin/fee-schedules'))
      .set(as(admin))
      .send({
        code: `FEATURED_${Date.now()}`,
        kind: 'FEATURED_LISTING',
        calculation: 'BASIS_POINTS',
        basisPoints: 100,
        bearer: 'PAYER',
        disclosureText: { en: 'x', am: 'x' },
        effectiveFrom: new Date().toISOString(),
      });
    expect(percent.status).toBe(400);
    const draft = expectStatus(
      await t.http
        .post(api('/admin/fee-schedules'))
        .set(as(admin))
        .send({
          code: `FEATURED_${Date.now()}`,
          kind: 'FEATURED_LISTING',
          calculation: 'FIXED',
          fixedAmount: '50.00',
          bearer: 'PAYER',
          disclosureText: { en: '50 ETB a day, shown first on Discover', am: 'በቀን 50 ብር' },
          effectiveFrom: new Date(Date.now() - 60_000).toISOString(),
        }),
      201,
    );
    const sub = expectStatus(
      await t.http
        .post(api(`/admin/fee-schedules/${draft.body.id}/submit`))
        .set(as(admin))
        .send({ legalApprovalRef: 'LEGAL-2026-040', reason: 'Featured listing price' }),
      200,
    );
    expectStatus(await decideApproval(approver, sub.body.approvalId), 200);

    const { org, g } = await listedGroup();
    const stranger = await verifiedUser(t);
    expect((await t.http.get(api(`/ekubs/${g.id}/featured`)).set(bearer(stranger.accessToken))).status).toBe(
      404,
    );
    const view = await t.http
      .get(api(`/ekubs/${g.id}/featured`))
      .set(bearer(org.accessToken))
      .expect(200);
    expect(view.body.price).toMatchObject({ perDay: { amount: '50.00' }, label: '50.00 ETB', maxDays: 30 });
    expect(
      (
        await t.http
          .post(api(`/ekubs/${g.id}/featured`))
          .set(bearer(org.accessToken))
          .set(idem())
          .send({ days: 31 })
      ).status,
    ).toBe(400);
    const started = expectStatus(
      await t.http
        .post(api(`/ekubs/${g.id}/featured`))
        .set(bearer(org.accessToken))
        .set(idem())
        .send({ days: 3 }),
      201,
    );
    expect(started.body.listing).toMatchObject({ status: 'AWAITING_PAYMENT', amount: { amount: '150.00' } });
    expect(started.body.payTo[0]).toMatchObject({
      owner: 'COMPANY',
      accountNumber: expect.stringMatching(/^\+2519/),
    });
    const listingId = started.body.listing.id as string;

    // Wrong amount, no proof, someone else's listing.
    const wrong = await report(org, {
      purpose: 'FEATURED_LISTING',
      targetId: listingId,
      amount: '100.00',
      externalReference: txn(),
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('AMOUNT_MISMATCH');
    const noProof = await report(org, { purpose: 'FEATURED_LISTING', targetId: listingId, amount: '150.00' });
    expect(noProof.body.code).toBe('PROOF_REQUIRED');
    const notMine = await report(stranger, {
      purpose: 'FEATURED_LISTING',
      targetId: listingId,
      amount: '150.00',
      externalReference: txn(),
    });
    expect(notMine.status).toBe(404);

    const ref = txn();
    const first = expectStatus(
      await report(org, {
        purpose: 'FEATURED_LISTING',
        targetId: listingId,
        amount: '150.00',
        externalReference: ref,
      }),
      201,
    );
    expect(first.body.status).toBe('PENDING');
    const again = await report(org, {
      purpose: 'FEATURED_LISTING',
      targetId: listingId,
      amount: '150.00',
      externalReference: txn(),
    });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('PAYMENT_ALREADY_IN_PROGRESS');

    // Staff see it with the payer's KYC level and trust; reject needs a reason the payer sees.
    const queue = await t.http
      .get(api('/admin/manual-payments'))
      .set(bearer(operator.accessToken))
      .expect(200);
    const item = queue.body.data.find((d: { id: string }) => d.id === first.body.id);
    expect(item).toMatchObject({
      purpose: 'FEATURED_LISTING',
      expected: { amount: '150.00' },
      target: { kind: 'FEATURED_LISTING', days: 3, group: { id: g.id } },
      payer: { kycLevel: 'L2_VERIFIED', trust: { level: 'NEW' } },
      paidInto: { providerCode: 'TELEBIRR' },
    });
    expect(item.payer.phoneMasked).toMatch(/\*{4}/);
    expect((await decide(first.body.id, { decision: 'REJECT' })).body.code).toBe('REJECTION_REASON_REQUIRED');
    const rejected = await decide(first.body.id, {
      decision: 'REJECT',
      reason: 'No transfer with this ID reached us',
    }).then((r) => expectStatus(r, 200));
    expect(rejected.body).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'No transfer with this ID reached us',
    });
    const mine = await t.http.get(api('/manual-payments')).set(bearer(org.accessToken)).expect(200);
    expect(mine.body.data[0]).toMatchObject({
      id: first.body.id,
      rejectionReason: 'No transfer with this ID reached us',
    });
    await waitFor(() =>
      t.prisma.notification.findFirst({
        where: { userId: org.userId, templateKey: 'TRANSFER_NOT_ACCEPTED' },
      }),
    );
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'manual_payment.rejected', resourceId: first.body.id },
      }),
    ).toBe(1);

    // A rejected ID is flagged when reused; a decided payment cannot be decided twice.
    const second = expectStatus(
      await report(org, {
        purpose: 'FEATURED_LISTING',
        targetId: listingId,
        amount: '150.00',
        externalReference: ref,
      }),
      201,
    );
    const row = await t.prisma.manualPayment.findUniqueOrThrow({ where: { id: second.body.id } });
    expect(row.riskFlags).toContain('REFERENCE_REJECTED_BEFORE');
    expect((await decide(first.body.id, { decision: 'APPROVE' })).status).toBe(409);

    const before = await balance(PlatformAccount.FEATURED_LISTINGS);
    expectStatus(await decide(second.body.id, { decision: 'APPROVE' }), 200);
    expect((await balance(PlatformAccount.FEATURED_LISTINGS)) - before).toBe(15_000n);
    const listing = await t.prisma.featuredListing.findUniqueOrThrow({ where: { id: listingId } });
    expect(listing.status).toBe('ACTIVE');
    expect(listing.endsAt!.getTime() - listing.startsAt!.getTime()).toBe(3 * 86_400_000);
    await waitFor(() =>
      t.prisma.notification.findFirst({
        where: { userId: org.userId, templateKey: 'FEATURED_LISTING_ACTIVE' },
      }),
    );

    // The same transaction ID cannot back another payment.
    const other = await listedGroup();
    const l2 = expectStatus(
      await t.http
        .post(api(`/ekubs/${other.g.id}/featured`))
        .set(bearer(other.org.accessToken))
        .set(idem())
        .send({ days: 1 }),
      201,
    );
    const reused = await report(other.org, {
      purpose: 'FEATURED_LISTING',
      targetId: l2.body.listing.id,
      amount: '50.00',
      externalReference: ` ${ref.toLowerCase()} `,
    });
    expect(reused.status).toBe(409);
    expect(reused.body.code).toBe('TRANSACTION_ID_ALREADY_USED');

    const list = await t.http
      .get(api('/discovery/ekubs?limit=100&sort=-createdAt'))
      .set(bearer(stranger.accessToken))
      .expect(200);
    expect(list.body.featured.map((f: { id: string }) => f.id)).toContain(g.id);
    expect(list.body.featured.find((f: { id: string }) => f.id === g.id).featured).toBe(true);
    expect(list.body.data.find((d: { id: string }) => d.id === g.id).featured).toBe(true);
    expect(list.body.featured.map((f: { id: string }) => f.id)).not.toContain(other.g.id);
    const filtered = await t.http
      .get(api('/discovery/ekubs?limit=100&minAmount=999999.00'))
      .set(bearer(stranger.accessToken))
      .expect(200);
    expect(filtered.body.featured).toEqual([]);
  });

  it('only a public Ekub can be featured, and staff cannot approve their own transfer', async () => {
    const org = await verifiedUser(t);
    const g = await createGroup(t, org);
    const res = await t.http
      .post(api(`/ekubs/${g.id}/featured`))
      .set(bearer(org.accessToken))
      .set(idem())
      .send({ days: 2 });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toMatchObject({ field: 'groupId', code: 'NOT_PUBLIC' });
    const auditor = await createStaff(t, 'AUDITOR');
    expect((await decide(randomUUID(), { decision: 'APPROVE' }, auditor)).status).toBe(403);
    expect((await t.http.get(api('/admin/manual-payments')).set(bearer(org.accessToken))).status).toBe(401);
  });
});

describe('paid plan by transfer', () => {
  it('opens an invoice, books VAT apart from revenue on approval and starts the plan', async () => {
    const plan = await t.prisma.subscriptionPlan.upsert({
      where: { code_version: { code: 'TEST_PREMIUM_TRANSFER', version: 1 } },
      create: {
        code: 'TEST_PREMIUM_TRANSFER',
        version: 1,
        name: 'Premium (transfer test)',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: 30_000n,
        limits: { maxActiveGroups: 5, maxMembersPerGroup: 50, publicGroups: false },
      },
      update: {},
    });
    const org = await verifiedUser(t, 'L2_VERIFIED');
    const started = expectStatus(
      await t.http
        .post(api('/subscriptions/by-transfer'))
        .set(bearer(org.accessToken))
        .set(idem())
        .send({ planId: plan.id }),
      201,
    );
    expect(started.body.subscription.status).toBe('PENDING');
    expect(started.body.invoice.status).toBe('OPEN');
    expect(started.body.payTo.length).toBeGreaterThan(0);
    const total = started.body.invoice.total.amount as string;
    const taxSantim = BigInt(started.body.invoice.taxAmount.amount.replace('.', ''));

    const paid = expectStatus(
      await report(org, {
        purpose: 'SUBSCRIPTION_INVOICE',
        targetId: started.body.invoice.id,
        amount: total,
        externalReference: txn(),
      }),
      201,
    );
    // While a transfer waits for staff, a new checkout is refused (no double charge).
    const twice = await t.http
      .post(api('/subscriptions/by-transfer'))
      .set(bearer(org.accessToken))
      .set(idem())
      .send({ planId: plan.id });
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('PAYMENT_ALREADY_IN_PROGRESS');

    const before = {
      subs: await balance(PlatformAccount.SUBSCRIPTIONS),
      tax: await balance(PlatformAccount.TAX_PAYABLE),
    };
    expectStatus(await decide(paid.body.id, { decision: 'APPROVE' }), 200);
    expect((await balance(PlatformAccount.SUBSCRIPTIONS)) - before.subs).toBe(30_000n);
    expect((await balance(PlatformAccount.TAX_PAYABLE)) - before.tax).toBe(taxSantim);
    const me = await t.http.get(api('/subscriptions/me')).set(bearer(org.accessToken)).expect(200);
    expect(me.body.subscription).toMatchObject({ status: 'ACTIVE', plan: { code: 'TEST_PREMIUM_TRANSFER' } });
    const invoice = await t.prisma.invoice.findUniqueOrThrow({ where: { id: started.body.invoice.id } });
    expect(invoice.status).toBe('PAID');
    expect(invoice.ledgerTransactionId).not.toBeNull();
  });
});
