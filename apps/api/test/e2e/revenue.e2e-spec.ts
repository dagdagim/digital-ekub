/**
 * Platform revenue on company-managed Ekubs: admin-set rates (fee schedules, second admin), shown to
 * members before joining, taken from the payout (service fee, late-fee share, guarantee fund), a
 * second admin for large payouts, ledger and fee records, and the earnings report. Also the
 * admin-set free-plan member limit.
 */
import { randomUUID } from 'node:crypto';
import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { Accounts, PlatformAccount } from '../../src/modules/ledger/domain/accounts';
import { trustForUsers } from '../../src/common/domain/trust';
import { Money } from '../../src/common/money/money';
import { RoundProgress } from '../../src/modules/payouts/application/round-progress';
import {
  accept,
  rulesInput,
  codeInvite,
  confirm,
  createGroup,
  expectStatus,
  idem,
  stepUp,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import { activePayoutAccount, api, CUSTODY_ENV, obligationOf } from '../helpers/finance';
import { RoundsService } from '../../src/modules/ekub/application/rounds.service';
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
let operator: StaffUser;

beforeAll(async () => {
  // Custody licensed (company-managed Ekubs); a second admin for payouts above 1,000 ETB.
  t = await createTestApp({ ...CUSTODY_ENV, PAYOUT_DUAL_APPROVAL_THRESHOLD: '1000.00' });
  admin = await createStaff(t, 'SUPER_ADMIN');
  approver = await createStaff(t, 'FINANCE_APPROVER');
  operator = await createStaff(t, 'FINANCE_OPERATOR');
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const as = (s: StaffUser) => ({ ...bearer(s.accessToken), ...idem() });
const decide = (s: StaffUser, approvalId: string, decision: 'APPROVE' | 'REJECT' = 'APPROVE') =>
  t.http
    .post(api(`/admin/approval-requests/${approvalId}/decide`))
    .set(as(s))
    .send({ decision, note: 'Checked' });
const balance = async (code: string) => (await t.app.get(LedgerService).balance(code)).santim;

async function activeFee(kind: string, basisPoints: number, en: string) {
  const draft = expectStatus(
    await t.http
      .post(api('/admin/fee-schedules'))
      .set(as(admin))
      .send({
        code: `${kind}_${Date.now()}`,
        kind,
        calculation: 'BASIS_POINTS',
        basisPoints,
        bearer: 'RECIPIENT',
        disclosureText: { en, am: en },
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

/** A company-managed Ekub of three, round 1 collecting, its recipient with an active payout account. */
async function companyEkub() {
  const organizer = await verifiedUser(t);
  const g = await createGroup(t, organizer, { rules: { contributionCollector: 'COMPANY' } });
  await submit(t, g);
  expectStatus(await confirm(t, organizer, g.id, g.hash), 200);
  const code = await codeInvite(t, g);
  const members: RegisteredUser[] = [organizer];
  for (let i = 0; i < 2; i++) {
    const m = await verifiedUser(t);
    expectStatus(await accept(t, m, { code }, g.hash), 201);
    members.push(m);
  }
  expectStatus(
    await t.http
      .post(api(`/ekubs/${g.id}/activate`))
      .set(bearer(organizer.accessToken))
      .set(idem()),
    200,
  );
  const round = await t.prisma.round.findFirstOrThrow({ where: { groupId: g.id, roundNumber: 1 } });
  await t.prisma.round.update({ where: { id: round.id }, data: { startsAt: new Date(Date.now() - 60_000) } });
  await t.app.get(RoundsService).openDueRounds();
  const recipient = members[1]!;
  await activePayoutAccount(t, recipient);
  const rcpt = await t.prisma.membership.findFirstOrThrow({
    where: { groupId: g.id, userId: recipient.userId },
  });
  await t.prisma.round.update({ where: { id: round.id }, data: { recipientMembershipId: rcpt.id } });
  return { g, organizer, members, recipient, roundId: round.id };
}

describe('company-managed Ekub revenue', () => {
  beforeAll(async () => {
    await activeFee('PAYOUT_SERVICE_FEE', 200, 'Service fee: 2% of each payout');
    await activeFee('LATE_FEE_SHARE', 5000, 'Digital Ekub keeps half of each late fee');
    await activeFee('GUARANTEE_FUND', 100, '1% of each round goes to the guarantee fund');
    await activeCompanyAccount();
  });

  it('members see every charge before joining, with what the recipient gets', async () => {
    const { g, members } = await companyEkub();
    const view = await t.http
      .get(api(`/ekubs/${g.id}`))
      .set(bearer(members[2]!.accessToken))
      .expect(200);
    expect(view.body.rules.platformFees).toMatchObject({
      payoutServiceFee: { label: '2%', exampleAmount: { amount: '60.00' } },
      guaranteeFund: { label: '1%', exampleAmount: { amount: '30.00' } },
      lateFeeShare: { label: '50%', exampleAmount: null },
      example: { pot: { amount: '3000.00' }, youReceive: { amount: '2910.00' } },
    });
    expect(view.body.rules.platformFees.payoutServiceFee.disclosure.en).toContain('2% of each payout');
  });

  it('pays out net of fees after a second admin; ledger, fee records and earnings follow', async () => {
    const { g, organizer, members, recipient, roundId } = await companyEkub();
    // One member pays late: a 100 ETB late fee rides on their contribution.
    const late = await obligationOf(t, roundId, members[2]!);
    await t.prisma.contributionObligation.update({ where: { id: late.id }, data: { lateFeeDue: 10_000n } });
    for (const m of members) {
      const ob = await obligationOf(t, roundId, m);
      const rec = expectStatus(
        await t.http
          .post(api(`/contributions/${ob.id}/off-platform`))
          .set(bearer(m.accessToken))
          .set(idem())
          .send({
            providerCode: 'TELEBIRR',
            amount: m === members[2] ? '1100.00' : '1000.00',
            externalReference: `TB${randomUUID().slice(0, 10)}`,
            paidAt: new Date().toISOString(),
          }),
        201,
      );
      expectStatus(
        await t.http
          .post(api(`/admin/deposits/${rec.body.id}/decision`))
          .set(as(operator))
          .send({ decision: 'APPROVE' }),
        200,
      );
    }
    expect(await balance(Accounts.custodyPool(g.id))).toBe(310_000n);
    await t.prisma.round.update({
      where: { id: roundId },
      data: { scheduledPayoutAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundProgress).advance();

    // The organizer cannot pay out company money themselves.
    const own = await t.http
      .post(api('/payouts'))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ roundId });
    expect(own.status).toBe(422);
    expect(own.body.code).toBe('PAYOUT_NOT_APPLICABLE');

    const preview = await t.http
      .get(api(`/admin/company-payouts/rounds/${roundId}/preview`))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(preview.body).toMatchObject({
      eligible: true,
      needsSecondApproval: true,
      breakdown: {
        contributions: { amount: '3000.00' },
        lateFees: { amount: '100.00' },
        gross: { amount: '3100.00' },
        serviceFee: { amount: '60.00' },
        lateFeeShare: { amount: '50.00' },
        guaranteeFund: { amount: '30.00' },
        net: { amount: '2960.00' },
      },
      destination: { providerCode: 'TELEBIRR', accountName: 'Abebe Kebede' },
    });
    expect(preview.body.destination.accountMasked).toMatch(/\*{4}/);

    const before = {
      funds: await balance(PlatformAccount.COMPANY_FUNDS),
      service: await balance(PlatformAccount.SERVICE_FEES),
      lateShare: await balance(PlatformAccount.LATE_FEE_SHARE),
      guarantee: await balance(PlatformAccount.GUARANTEE_FUND),
    };
    const prepared = expectStatus(
      await t.http
        .post(api(`/admin/company-payouts/rounds/${roundId}`))
        .set(as(operator))
        .send({}),
      201,
    );
    expect(prepared.body).toMatchObject({ status: 'PENDING_APPROVAL', amount: { amount: '2960.00' } });
    const approvalId = prepared.body.secondApproval.approvalId as string;
    const again = await t.http
      .post(api(`/admin/company-payouts/rounds/${roundId}`))
      .set(as(operator))
      .send({});
    expect(again.status).toBe(409);

    // Nothing can be sent, nor the number revealed, until a second admin approves.
    const early = await t.http
      .get(api(`/admin/company-payouts/${prepared.body.id}/destination`))
      .set(bearer(operator.accessToken));
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('SECOND_APPROVAL_REQUIRED');
    expectStatus(await decide(approver, approvalId), 200);

    const dest = await t.http
      .get(api(`/admin/company-payouts/${prepared.body.id}/destination`))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(dest.body).toMatchObject({ providerCode: 'TELEBIRR', amount: { amount: '2960.00' } });
    expect(dest.body.accountNumber).toMatch(/^\+2519\d{8}$/);
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'company_payout.destination_viewed', actorId: operator.userId },
      }),
    ).toBeGreaterThan(0);

    const noProof = await t.http
      .post(api(`/admin/company-payouts/${prepared.body.id}/sent`))
      .set(as(operator))
      .send({ providerCode: 'TELEBIRR' });
    expect(noProof.status).toBe(422);
    const sent = expectStatus(
      await t.http
        .post(api(`/admin/company-payouts/${prepared.body.id}/sent`))
        .set(as(operator))
        .send({ providerCode: 'TELEBIRR', reference: 'TBPAYOUT0001' }),
      200,
    );
    expect(sent.body).toMatchObject({
      status: 'EXECUTING',
      payout: { status: 'AWAITING_RECIPIENT_CONFIRMATION', externalReference: 'TBPAYOUT0001' },
    });

    expect(await balance(Accounts.custodyPool(g.id))).toBe(0n);
    expect((await balance(PlatformAccount.COMPANY_FUNDS)) - before.funds).toBe(-296_000n);
    expect((await balance(PlatformAccount.SERVICE_FEES)) - before.service).toBe(6_000n);
    expect((await balance(PlatformAccount.LATE_FEE_SHARE)) - before.lateShare).toBe(5_000n);
    expect((await balance(PlatformAccount.GUARANTEE_FUND)) - before.guarantee).toBe(3_000n);
    const records = await t.prisma.feeRecord.findMany({ where: { payoutId: sent.body.payout.id } });
    expect(records.map((r) => r.amount).sort()).toEqual([3_000n, 5_000n, 6_000n]);

    // The recipient confirms the net amount; the round completes and the memo pool empties.
    await stepUp(t, recipient);
    const confirmed = await t.http
      .post(api(`/payouts/${prepared.body.id}/confirm-receipt`))
      .set(bearer(recipient.accessToken))
      .set(idem())
      .send({ decision: 'CONFIRM', receivedAmount: '2960.00', method: 'MOBILE_MONEY_P2P' })
      .expect(200);
    expect(confirmed.body.status).toBe('COMPLETED');
    expect(await balance(Accounts.trackingPool(g.id))).toBe(0n);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const report = await t.http
      .get(api(`/admin/earnings?period=month&from=${yesterday}&to=${tomorrow}`))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(Number(report.body.bySource.SERVICE_FEES.amount)).toBeGreaterThanOrEqual(60);
    expect(Number(report.body.bySource.LATE_FEE_SHARE.amount)).toBeGreaterThanOrEqual(50);
    expect(Number(report.body.guaranteeFundIn.amount)).toBeGreaterThanOrEqual(30);
    expect(report.body.series.length).toBeGreaterThan(0);
    const bad = await t.http
      .get(api(`/admin/earnings?period=day&from=2020-01-01&to=2026-12-31`))
      .set(bearer(operator.accessToken));
    expect(bad.status).toBe(400);
    const approverView = await t.http
      .get(api('/admin/earnings?period=day&from=2026-01-01&to=2026-01-02'))
      .set(bearer(approver.accessToken));
    expect(approverView.status).toBe(200); // finance approvers may read earnings

    // The staff pages open with nothing chosen: the last 30 days by day, and the money held.
    const opened = await t.http.get(api('/admin/earnings')).set(bearer(operator.accessToken)).expect(200);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(new Date());
    expect(opened.body).toMatchObject({ period: 'day', to: today });
    expect((Date.parse(opened.body.to) - Date.parse(opened.body.from)) / 86_400_000).toBe(29);
    expect(Number(opened.body.bySource.SERVICE_FEES.amount)).toBeGreaterThanOrEqual(60);
    const byMonth = await t.http
      .get(api('/admin/earnings?period=month'))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(byMonth.body.period).toBe('month');
    const tb = await t.http.get(api('/admin/ledger/trial-balance')).set(bearer(operator.accessToken)).expect(200);
    expect(tb.body).toMatchObject({ book: 'CUSTODY', balanced: true });
  });

  it('a second admin can refuse a large payout; the round can then be prepared again', async () => {
    const { members, roundId } = await companyEkub();
    for (const m of members) {
      const ob = await obligationOf(t, roundId, m);
      const rec = expectStatus(
        await t.http
          .post(api(`/contributions/${ob.id}/off-platform`))
          .set(bearer(m.accessToken))
          .set(idem())
          .send({
            providerCode: 'TELEBIRR',
            amount: '1000.00',
            externalReference: `TB${randomUUID().slice(0, 10)}`,
            paidAt: new Date().toISOString(),
          }),
        201,
      );
      await t.http
        .post(api(`/admin/deposits/${rec.body.id}/decision`))
        .set(as(operator))
        .send({ decision: 'APPROVE' })
        .expect(200);
    }
    await t.prisma.round.update({
      where: { id: roundId },
      data: { scheduledPayoutAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundProgress).advance();
    const prepared = expectStatus(
      await t.http
        .post(api(`/admin/company-payouts/rounds/${roundId}`))
        .set(as(operator))
        .send({}),
      201,
    );
    expectStatus(await decide(approver, prepared.body.secondApproval.approvalId, 'REJECT'), 200);
    const after = await t.http
      .get(api(`/admin/company-payouts/${prepared.body.id}`))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(after.body.status).toBe('REJECTED');
    expectStatus(
      await t.http
        .post(api(`/admin/company-payouts/rounds/${roundId}`))
        .set(as(operator))
        .send({}),
      201,
    );
  });
  it('the guarantee fund pays a missed contribution after a second admin; the miss stays on trust', async () => {
    const { g, members, roundId } = await companyEkub();
    const [, payerA, missing] = members as [RegisteredUser, RegisteredUser, RegisteredUser];
    for (const m of [members[0]!, payerA]) {
      const ob = await obligationOf(t, roundId, m);
      const rec = expectStatus(
        await t.http
          .post(api(`/contributions/${ob.id}/off-platform`))
          .set(bearer(m.accessToken))
          .set(idem())
          .send({
            providerCode: 'TELEBIRR',
            amount: '1000.00',
            externalReference: `TB${randomUUID().slice(0, 10)}`,
            paidAt: new Date().toISOString(),
          }),
        201,
      );
      await t.http
        .post(api(`/admin/deposits/${rec.body.id}/decision`))
        .set(as(operator))
        .send({ decision: 'APPROVE' })
        .expect(200);
    }
    const missed = await obligationOf(t, roundId, missing);
    await t.prisma.contributionObligation.update({ where: { id: missed.id }, data: { status: 'DEFAULTED' } });

    // Not enough in the fund yet: refused.
    const ledger = t.app.get(LedgerService);
    const fund = await balance(PlatformAccount.GUARANTEE_FUND);
    if (fund < 100_000n) {
      const poor = await t.http
        .post(api('/admin/guarantee-covers'))
        .set(as(operator))
        .send({ obligationId: missed.id, reason: 'Member stopped paying' });
      expect(poor.status).toBe(422);
      expect(poor.body.code).toBe('LEDGER_INSUFFICIENT_BALANCE');
      // The company tops the fund up (booked as an adjustment for the test).
      await t.prisma.$transaction(async (tx) => {
        await ledger.post(
          tx as never,
          {
            book: 'CUSTODY',
            type: 'RECONCILIATION_ADJUSTMENT',
            idempotencyKey: `test-fund-topup:${randomUUID()}`,
            source: { type: 'RECON', id: randomUUID() },
            description: 'Test: fund the guarantee fund',
            lines: [
              {
                accountCode: PlatformAccount.COMPANY_FUNDS,
                direction: 'DEBIT',
                amount: Money.ofSantim(200_000n),
              },
              {
                accountCode: PlatformAccount.GUARANTEE_FUND,
                direction: 'CREDIT',
                amount: Money.ofSantim(200_000n),
              },
            ],
          },
          { type: 'SYSTEM' },
        );
      });
    }
    const asked = expectStatus(
      await t.http
        .post(api('/admin/guarantee-covers'))
        .set(as(operator))
        .send({ obligationId: missed.id, reason: 'Member stopped paying after their turn' }),
      201,
    );
    expect(asked.body).toMatchObject({ status: 'PENDING_APPROVAL', amount: { amount: '1000.00' } });
    const twice = await t.http
      .post(api('/admin/guarantee-covers'))
      .set(as(operator))
      .send({ obligationId: missed.id, reason: 'Asking again' });
    expect(twice.status).toBe(409);
    const self = await t.http
      .post(api(`/admin/approval-requests/${asked.body.approvalRequestId}/decide`))
      .set(as(operator))
      .send({ decision: 'APPROVE', note: 'Self' });
    expect(self.status).toBe(403);

    const fundBefore = await balance(PlatformAccount.GUARANTEE_FUND);
    expectStatus(await decide(approver, asked.body.approvalRequestId), 200);
    expect(fundBefore - (await balance(PlatformAccount.GUARANTEE_FUND))).toBe(100_000n);
    expect(await balance(Accounts.custodyPool(g.id))).toBe(300_000n);
    expect(await balance(Accounts.trackingPool(g.id))).toBe(300_000n);
    expect(
      (await t.prisma.contributionObligation.findUniqueOrThrow({ where: { id: missed.id } })).status,
    ).toBe('WAIVED');
    const overview = await t.http
      .get(api('/admin/guarantee-fund'))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(overview.body.covers.find((c: { id: string }) => c.id === asked.body.id).status).toBe('EXECUTED');
    const trust = (await trustForUsers(t.prisma, [missing.userId])).get(missing.userId)!;
    expect(trust.missed).toBe(1);

    await t.prisma.round.update({
      where: { id: roundId },
      data: { scheduledPayoutAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundProgress).advance();
    const preview = await t.http
      .get(api(`/admin/company-payouts/rounds/${roundId}/preview`))
      .set(bearer(operator.accessToken))
      .expect(200);
    expect(preview.body).toMatchObject({ eligible: true, breakdown: { gross: { amount: '3000.00' } } });
  });
});

describe('admin-set free plan member limit', () => {
  it('the free plan follows the limit the admin sets, after a second approver', async () => {
    const organizer = await verifiedUser(t);
    const set = await t.http
      .put(api('/admin/config/plans.free_max_members'))
      .set(as(admin))
      .send({ value: 4, reason: 'Free plan covers small family Ekubs' })
      .expect(200);
    expect(set.body.status).toBe('PENDING_APPROVAL');
    expectStatus(await decide(approver, set.body.approvalRequestId), 200);
    try {
      const big = await t.http
        .post(api('/ekubs'))
        .set(bearer(organizer.accessToken))
        .set(idem())
        .send({
          name: 'Too big for free',
          visibility: 'PRIVATE',
          operatingMode: 'TRACKING',
          rules: rulesInput({ maxMembers: 5 }),
        });
      expect(big.status).toBe(400);
      expect(big.body.errors[0]).toMatchObject({ field: 'rules.maxMembers', code: 'PLAN_LIMIT' });
      await createGroup(t, organizer, { rules: { maxMembers: 4 } });
    } finally {
      const back = await t.http
        .put(api('/admin/config/plans.free_max_members'))
        .set(as(admin))
        .send({ value: null, reason: 'Back to the deployment default' })
        .expect(200);
      await decide(approver, back.body.approvalRequestId);
    }
  });
});
