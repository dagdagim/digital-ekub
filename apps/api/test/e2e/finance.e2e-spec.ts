import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { Accounts, PlatformAccount } from '../../src/modules/ledger/domain/accounts';
import { RoundProgress } from '../../src/modules/payouts/application/round-progress';
import { expectStatus, idem, rulesInput, stepUp, verifiedUser } from '../helpers/ekub';
import {
  activeGroup,
  ActiveGroup,
  api,
  CUSTODY_ENV,
  deliverWebhooks,
  obligationOf,
  sandbox,
  startPayment,
} from '../helpers/finance';
import { bearer, createStaff, createTestApp, resetRateLimits, StaffUser, TestApp } from '../helpers/test-app';

let t: TestApp;
let operator: StaffUser;
let approver: StaffUser;

beforeAll(async () => {
  t = await createTestApp(CUSTODY_ENV);
  operator = await createStaff(t, 'FINANCE_OPERATOR');
  approver = await createStaff(t, 'FINANCE_APPROVER');
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
  await t.redis.del('sandbox:program:DISBURSEMENT', 'sandbox:program:COLLECTION', 'sandbox:program:REFUND');
});

const ledger = () => t.app.get(LedgerService);
const as = (s: StaffUser) => bearer(s.accessToken);

async function paidGroup(
  amount = '1000.00',
): Promise<{ g: ActiveGroup; refs: string[]; paymentIds: string[] }> {
  const g = await activeGroup(t, { custodial: true, rules: { contributionAmount: amount } });
  const refs: string[] = [];
  const paymentIds: string[] = [];
  for (const m of g.members) {
    const { ob, res } = await startPayment(t, g, m);
    expectStatus(res, 202);
    const p = await t.prisma.paymentTransaction.findFirstOrThrow({ where: { obligationId: ob.id } });
    await deliverWebhooks(t, p.reference);
    refs.push(p.reference);
    paymentIds.push(p.id);
  }
  return { g, refs, paymentIds };
}

async function decide(s: StaffUser, approvalId: string, decision: 'APPROVE' | 'REJECT' = 'APPROVE') {
  return t.http
    .post(api(`/admin/approval-requests/${approvalId}/decide`))
    .set(as(s))
    .set(idem())
    .send({ decision, note: 'Checked' });
}

// ====================================================================== PAY-07

describe('PAY-07 reconciliation mismatches', () => {
  it('records each mismatch, blocks the group payout until resolved, posts statement fees', async () => {
    const periodStart = new Date(Date.now() - 1000);
    const { g, refs, paymentIds } = await paidGroup();
    await sandbox(t).statementAmount(refs[0]!, 99_900n); // AMOUNT_MISMATCH
    await sandbox(t).hideFromStatement(refs[1]!); // MISSING_AT_PROVIDER
    await sandbox(t).statementFee(refs[2]!, 250n); // MATCHED with a fee
    const strangerRef = `SBX-UNKNOWN-${Date.now()}`;
    await sandbox(t).addStatementLine({
      providerReference: strangerRef,
      operation: 'COLLECTION',
      amountSantim: 5_000n,
      feeSantim: 0n,
      status: 'SUCCEEDED',
      occurredAt: new Date(),
    }); // MISSING_INTERNAL
    const body = {
      providerCode: 'SANDBOX',
      periodStart: periodStart.toISOString(),
      periodEnd: new Date(Date.now() + 1000).toISOString(),
    };

    const run = expectStatus(
      await t.http.post(api('/admin/reconciliation/runs')).set(as(operator)).send(body),
      200,
    );
    expect(run.body.status).toBe('COMPLETED');
    const again = expectStatus(
      await t.http.post(api('/admin/reconciliation/runs')).set(as(operator)).send(body),
      200,
    );
    expect(again.body.id).toBe(run.body.id);

    const records = await t.prisma.reconciliationRecord.findMany({ where: { runId: run.body.id } });
    const byPayment = (id: string) => records.find((r) => r.paymentTransactionId === id)!;
    expect(byPayment(paymentIds[0]!).result).toBe('AMOUNT_MISMATCH');
    expect(byPayment(paymentIds[1]!).result).toBe('MISSING_AT_PROVIDER');
    expect(byPayment(paymentIds[2]!)).toMatchObject({ result: 'MATCHED', resolution: 'RESOLVED_NO_ACTION' });
    const stranger = records.find((r) => r.providerReference === strangerRef)!;
    expect(stranger.result).toBe('MISSING_INTERNAL');
    expect(
      await t.prisma.ledgerTransaction.count({
        where: { idempotencyKey: `provider-fee:${byPayment(paymentIds[2]!).id}` },
      }),
    ).toBe(1);

    // The group's payout is blocked while its records are unresolved.
    await t.prisma.round.update({
      where: { id: g.roundId },
      data: { scheduledPayoutAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundProgress).advance();
    const blocked = await t.http
      .post(api('/payouts'))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ roundId: g.roundId });
    expect(blocked.status).toBe(422);
    expect(blocked.body.failedChecks).toEqual(['NO_BLOCKING_RISK_HOLD']);

    const listed = expectStatus(
      await t.http
        .get(api(`/admin/reconciliation/records?runId=${run.body.id}&resolution=UNRESOLVED`))
        .set(as(operator)),
      200,
    );
    expect(listed.body.data.length).toBeGreaterThanOrEqual(3);
    for (const r of [byPayment(paymentIds[0]!), byPayment(paymentIds[1]!), stranger]) {
      expectStatus(
        await t.http
          .post(api(`/admin/reconciliation/records/${r.id}/resolve`))
          .set(as(operator))
          .set(idem())
          .send({ resolution: 'NO_ACTION', note: 'Statement corrected by provider' }),
        200,
      );
    }
    const twice = await t.http
      .post(api(`/admin/reconciliation/records/${stranger.id}/resolve`))
      .set(as(operator))
      .set(idem())
      .send({ resolution: 'NO_ACTION', note: 'Again please' });
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('RECON_RECORD_RESOLVED');

    const ok = await t.http
      .post(api('/payouts'))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ roundId: g.roundId });
    expect(ok.status).toBe(201);
  });

  it('an adjustment resolution posts only after a different person approves it', async () => {
    const periodStart = new Date(Date.now() - 1000);
    const { refs, paymentIds } = await paidGroup();
    await sandbox(t).statementAmount(refs[0]!, 99_000n);
    const run = expectStatus(
      await t.http
        .post(api('/admin/reconciliation/runs'))
        .set(as(operator))
        .send({
          providerCode: 'SANDBOX',
          periodStart: periodStart.toISOString(),
          periodEnd: new Date(Date.now() + 1000).toISOString(),
        }),
      200,
    );
    const record = await t.prisma.reconciliationRecord.findFirstOrThrow({
      where: { runId: run.body.id, paymentTransactionId: paymentIds[0]! },
    });
    const res = expectStatus(
      await t.http
        .post(api(`/admin/reconciliation/records/${record.id}/resolve`))
        .set(as(operator))
        .set(idem())
        .send({
          resolution: 'ADJUST',
          note: 'Provider kept 10.00 as an undisclosed charge',
          adjustment: {
            book: 'CUSTODY',
            description: 'Provider shortfall written off',
            lines: [
              { accountCode: PlatformAccount.LOSSES, direction: 'DEBIT', amount: '10.00' },
              { accountCode: Accounts.providerClearing('SANDBOX'), direction: 'CREDIT', amount: '10.00' },
            ],
          },
        }),
      200,
    );
    expect(res.body.record.resolution).toBe('UNRESOLVED');
    const approvalId = res.body.approvalId as string;
    expect(
      await t.prisma.ledgerTransaction.count({ where: { idempotencyKey: `recon-adjust:${approvalId}` } }),
    ).toBe(0);

    // The operator cannot decide; the approver can.
    expect((await decide(operator, approvalId)).status).toBe(403);
    const done = expectStatus(await decide(approver, approvalId), 200);
    expect(done.body.status).toBe('EXECUTED');
    expect(
      await t.prisma.ledgerTransaction.count({ where: { idempotencyKey: `recon-adjust:${approvalId}` } }),
    ).toBe(1);
    const closed = await t.prisma.reconciliationRecord.findUniqueOrThrow({ where: { id: record.id } });
    expect(closed).toMatchObject({ resolution: 'RESOLVED_ADJUSTED', resolvedById: approver.userId });
    expect(closed.adjustmentLedgerTxnId).toBeTruthy();
  });
});

// ====================================================================== approvals and ledger adjustments

describe('Ledger adjustments and generic approvals', () => {
  const lines = (amount = '1.00') => [
    { accountCode: PlatformAccount.PROVIDER_FEES, direction: 'DEBIT', amount },
    { accountCode: PlatformAccount.PLATFORM_CAPITAL, direction: 'CREDIT', amount },
  ];
  const adjust = (s: StaffUser, body: Record<string, unknown>) =>
    t.http.post(api('/admin/ledger/adjustments')).set(as(s)).set(idem()).send(body);

  it('validates, enforces maker-checker and detects payload tampering', async () => {
    const bad = await adjust(operator, {
      book: 'CUSTODY',
      description: 'Unbalanced test entry',
      reason: 'Testing validation',
      lines: [lines()[0], { ...lines()[1], amount: '2.00' }],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.code).toBe('LEDGER_INVALID_JOURNAL');
    const wrongBook = await adjust(operator, {
      book: 'TRACKING',
      description: 'Wrong book test entry',
      reason: 'Testing validation',
      lines: lines(),
    });
    expect(wrongBook.status).toBe(422);
    expect(
      (
        await adjust(approver, {
          book: 'CUSTODY',
          description: 'Not allowed',
          reason: 'No permission',
          lines: lines(),
        })
      ).status,
    ).toBe(403);

    const created = expectStatus(
      await adjust(operator, {
        book: 'CUSTODY',
        description: 'Capital injection for fees',
        reason: 'Monthly fee float',
        lines: lines(),
      }),
      201,
    );
    expect(created.body).toMatchObject({
      type: 'LEDGER_ADJUSTMENT',
      status: 'PENDING',
      requestedById: operator.userId,
    });

    // A requester who also holds the approver role still cannot approve their own request.
    await t.prisma.approvalRequest.update({
      where: { id: created.body.id },
      data: { requestedById: approver.userId },
    });
    const own = await decide(approver, created.body.id);
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('MAKER_CHECKER_VIOLATION');
    await t.prisma.approvalRequest.update({
      where: { id: created.body.id },
      data: { requestedById: operator.userId },
    });

    // The stored change is executed verbatim, so tampering with it is refused.
    const tampered = expectStatus(
      await adjust(operator, {
        book: 'CUSTODY',
        description: 'Capital injection two',
        reason: 'Monthly fee float',
        lines: lines(),
      }),
      201,
    );
    await t.prisma.approvalRequest.update({
      where: { id: tampered.body.id },
      data: { payload: { ...tampered.body.payload, lines: lines('999.00') } },
    });
    const refused = await decide(approver, tampered.body.id);
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe('APPROVAL_PAYLOAD_INVALID');

    const fees = await ledger().balance(PlatformAccount.PROVIDER_FEES);
    expectStatus(await decide(approver, created.body.id), 200);
    expect((await ledger().balance(PlatformAccount.PROVIDER_FEES)).santim - fees.santim).toBe(100n);
    const again = await decide(approver, created.body.id);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('APPROVAL_STATE_INVALID');

    const rejected = expectStatus(
      await adjust(operator, {
        book: 'CUSTODY',
        description: 'Capital injection three',
        reason: 'Monthly fee float',
        lines: lines(),
      }),
      201,
    );
    expect((await decide(approver, rejected.body.id, 'REJECT')).body.status).toBe('REJECTED');
    expect(
      await t.prisma.ledgerTransaction.count({
        where: { idempotencyKey: `recon-adjust:${rejected.body.id}` },
      }),
    ).toBe(0);
    const audit = await t.prisma.auditLog.count({
      where: { resourceId: created.body.id, action: 'approval.executed' },
    });
    expect(audit).toBe(1);
  });

  it('every staff member sees second approvals: what they may decide and what they asked for', async () => {
    const support = await createStaff(t, 'SUPPORT_AGENT');
    const admin = await createStaff(t, 'SUPER_ADMIN');
    const asked = expectStatus(
      await adjust(operator, {
        book: 'CUSTODY',
        description: 'Float for provider fees',
        reason: 'Who sees what',
        lines: lines(),
      }),
      201,
    );
    const id = asked.body.id as string;
    const listed = async (s: StaffUser, query: Record<string, string> = {}) => {
      const res = expectStatus(
        await t.http.get(api('/admin/approval-requests')).query({ limit: 100, ...query }).set(as(s)),
        200,
      );
      return (res.body.data as { id: string; youCanDecide: boolean; whoDecides: string }[]).find((r) => r.id === id);
    };

    // The person who asked follows it, and sees who it waits on; they cannot decide it.
    const own = await listed(operator, { scope: 'ASKED_BY_ME' });
    expect(own).toMatchObject({ youCanDecide: false, whoDecides: 'Finance approver' });
    expect(await listed(operator, { scope: 'TO_DECIDE' })).toBeUndefined();

    // The approver has it waiting, until they decide it.
    expect((await listed(approver, { scope: 'TO_DECIDE', status: 'PENDING' }))?.youCanDecide).toBe(true);
    const one = expectStatus(await t.http.get(api(`/admin/approval-requests/${id}`)).set(as(approver)), 200);
    expect(one.body.youCanDecide).toBe(true);

    // Staff who read the audit log see it, without a decision to make.
    expect((await listed(admin))?.youCanDecide).toBe(false);
    expect(await listed(admin, { scope: 'TO_DECIDE' })).toBeUndefined();

    // Support neither decides it nor asked for it: not theirs to see.
    expect(await listed(support)).toBeUndefined();
    expect((await t.http.get(api(`/admin/approval-requests/${id}`)).set(as(support))).status).toBe(404);

    expectStatus(await decide(approver, id), 200);
    expect(await listed(approver, { scope: 'TO_DECIDE' })).toBeUndefined();
    expect((await listed(operator, { scope: 'ASKED_BY_ME' }))?.youCanDecide).toBe(false);
  });
});

// ====================================================================== payment resolution

describe('Resolving payments held in suspense', () => {
  async function mismatched() {
    const g = await activeGroup(t, { custodial: true, rules: { contributionAmount: '1000.04' } });
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await t.prisma.paymentTransaction.findFirstOrThrow({ where: { obligationId: ob.id } });
    await deliverWebhooks(t, payment.reference);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'NEEDS_REVIEW',
    );
    return { g, payer, payment, ob };
  }
  const resolve = (paymentId: string, action: string) =>
    t.http
      .post(api(`/admin/payments/${paymentId}/resolve`))
      .set(as(operator))
      .set(idem())
      .send({ action, note: 'Reviewed with the member' });

  it('APPLY_SUSPENSE: approved, the received amount settles the contribution', async () => {
    const { g, payer, payment } = await mismatched();
    const fail = await resolve(payment.id, 'FAIL');
    expect(fail.status).toBe(409);
    expect(fail.body.code).toBe('PAYMENT_NOT_RESOLVABLE');

    const res = expectStatus(await resolve(payment.id, 'APPLY_SUSPENSE'), 200);
    expect((await resolve(payment.id, 'REFUND_SUSPENSE')).status).toBe(409); // one resolution at a time
    const suspense = await ledger().balance(PlatformAccount.SUSPENSE);
    expectStatus(await decide(approver, res.body.approvalId), 200);

    expect((await ledger().balance(PlatformAccount.SUSPENSE)).santim).toBe(suspense.santim - 99_904n);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(99_904n);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'SUCCEEDED',
    );
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('SETTLED');
    const c = await t.prisma.contribution.findFirstOrThrow({ where: { paymentTransactionId: payment.id } });
    expect(c).toMatchObject({ status: 'CONFIRMED', evidenceClass: 'PROVIDER_VERIFIED', amount: 99_904n });
  });

  it('REFUND_SUSPENSE: the obligation reopens and the money goes back after maker-checker', async () => {
    const { g, payer, payment } = await mismatched();
    const res = expectStatus(await resolve(payment.id, 'REFUND_SUSPENSE'), 200);
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('DUE');
    const refund = await t.prisma.refundRequest.findUniqueOrThrow({ where: { id: res.body.refundId } });
    expect(refund).toMatchObject({ status: 'REQUESTED', amount: 99_904n, reasonCode: 'SUSPENSE_REFUND' });

    await sandbox(t).programNext('REFUND', 'SUCCEED'); // 999.04 would trip the sandbox's .04 mismatch rule
    const approved = expectStatus(
      await t.http
        .post(api(`/admin/refunds/${refund.id}/approve`))
        .set(as(approver))
        .set(idem())
        .send({}),
      200,
    );
    expect(approved.body.status).toBe('PROCESSING');
    const rpId = (await t.prisma.refundRequest.findUniqueOrThrow({ where: { id: refund.id } }))
      .refundPaymentTransactionId!;
    const rp = await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: rpId } });
    expect(rp).toMatchObject({ purpose: 'REFUND', direction: 'DISBURSEMENT', status: 'PENDING_PROVIDER' });
    expect(rp.reference).toMatch(/^RFD-/);
    const suspense = await ledger().balance(PlatformAccount.SUSPENSE);
    await deliverWebhooks(t, rp.reference);
    expect((await t.prisma.refundRequest.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe(
      'COMPLETED',
    );
    expect((await ledger().balance(PlatformAccount.SUSPENSE)).santim).toBe(suspense.santim);
    expect(
      await t.prisma.ledgerTransaction.count({ where: { idempotencyKey: `refund-settle:${refund.id}` } }),
    ).toBe(1);
  });
});

// ====================================================================== refunds from a pool

describe('Refunds', () => {
  it('maker-checker, refundable limit, provider-confirmed settlement and failure', async () => {
    const { g, paymentIds } = await paidGroup();
    const create = (amount: string) =>
      t.http
        .post(api('/admin/refunds'))
        .set(as(operator))
        .set(idem())
        .send({ paymentId: paymentIds[0], amount, reasonCode: 'DISPUTE_UPHELD' });
    const tooMuch = await create('1000.01');
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.code).toBe('REFUND_EXCEEDS_AVAILABLE');
    const r1 = expectStatus(await create('400.00'), 201);
    const r2 = expectStatus(await create('100.01'), 201); // sandbox: refund fails
    expect((await create('500.00')).status).toBe(422); // 1000 − 400 − 100.01 left

    expect(
      (
        await t.http
          .post(api(`/admin/refunds/${r1.body.id}/approve`))
          .set(as(operator))
          .set(idem())
          .send({})
      ).status,
    ).toBe(403);
    await t.prisma.refundRequest.update({
      where: { id: r1.body.id },
      data: { requestedById: approver.userId },
    });
    const own = await t.http
      .post(api(`/admin/refunds/${r1.body.id}/approve`))
      .set(as(approver))
      .set(idem())
      .send({});
    expect(own.body.code).toBe('MAKER_CHECKER_VIOLATION');
    await t.prisma.refundRequest.update({
      where: { id: r1.body.id },
      data: { requestedById: operator.userId },
    });

    const pool = await ledger().balance(Accounts.custodyPool(g.id));
    const inTransit = await ledger().balance(Accounts.refundsInTransit('SANDBOX'));
    for (const id of [r1.body.id, r2.body.id]) {
      expectStatus(
        await t.http
          .post(api(`/admin/refunds/${id}/approve`))
          .set(as(approver))
          .set(idem())
          .send({}),
        200,
      );
    }
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(pool.santim - 40_000n - 10_001n);
    for (const id of [r1.body.id, r2.body.id]) {
      const row = await t.prisma.refundRequest.findUniqueOrThrow({
        where: { id },
        include: { refundPayment: true },
      });
      await deliverWebhooks(t, row.refundPayment!.reference);
    }
    expect((await t.prisma.refundRequest.findUniqueOrThrow({ where: { id: r1.body.id } })).status).toBe(
      'COMPLETED',
    );
    expect((await t.prisma.refundRequest.findUniqueOrThrow({ where: { id: r2.body.id } })).status).toBe(
      'FAILED',
    );
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(pool.santim - 40_000n);
    expect((await ledger().balance(Accounts.refundsInTransit('SANDBOX'))).santim).toBe(inTransit.santim);

    const list = expectStatus(
      await t.http.get(api('/admin/refunds?status=COMPLETED')).set(as(approver)),
      200,
    );
    expect(list.body.data.some((r: { id: string }) => r.id === r1.body.id)).toBe(true);
  });
});

// ====================================================================== fee schedules

describe('Fee schedules', () => {
  it('activation needs a legal reference and an independent approval; a new version retires the old', async () => {
    const code = `FEE_${Date.now()}`;
    const draft = (bps: number) =>
      t.http
        .post(api('/admin/fee-schedules'))
        .set(as(operator))
        .send({
          code,
          kind: 'CONTRIBUTION_SERVICE_FEE',
          calculation: 'BASIS_POINTS',
          basisPoints: bps,
          bearer: 'PAYER',
          disclosureText: { am: 'የአገልግሎት ክፍያ', en: 'Service fee' },
          effectiveFrom: new Date().toISOString(),
        });
    const missing = await t.http
      .post(api('/admin/fee-schedules'))
      .set(as(operator))
      .send({
        code,
        kind: 'PAYOUT_SERVICE_FEE',
        calculation: 'FIXED',
        bearer: 'RECIPIENT',
        disclosureText: { am: 'x', en: 'x' },
        effectiveFrom: new Date().toISOString(),
      });
    expect(missing.status).toBe(400);

    const v1 = expectStatus(await draft(100), 201);
    expect(v1.body).toMatchObject({ version: 1, status: 'DRAFT' });
    await expect(
      t.prisma.feeSchedule.update({ where: { id: v1.body.id }, data: { status: 'ACTIVE' } }),
    ).rejects.toThrow();

    const submit = (id: string) =>
      t.http
        .post(api(`/admin/fee-schedules/${id}/submit`))
        .set(as(operator))
        .send({ legalApprovalRef: 'LEGAL-2026-014', reason: 'Approved by counsel' });
    const s1 = expectStatus(await submit(v1.body.id), 200);
    expect(s1.body.feeSchedule.status).toBe('PENDING_APPROVAL');
    expectStatus(await decide(approver, s1.body.approvalId), 200);
    expect((await t.prisma.feeSchedule.findUniqueOrThrow({ where: { id: v1.body.id } })).status).toBe(
      'ACTIVE',
    );

    const v2 = expectStatus(await draft(150), 201);
    expect(v2.body.version).toBe(2);
    const s2 = expectStatus(await submit(v2.body.id), 200);
    expect((await decide(approver, s2.body.approvalId, 'REJECT')).status).toBe(200);
    expect((await t.prisma.feeSchedule.findUniqueOrThrow({ where: { id: v2.body.id } })).status).toBe(
      'DRAFT',
    );
    const s3 = expectStatus(await submit(v2.body.id), 200);
    expectStatus(await decide(approver, s3.body.approvalId), 200);
    expect((await t.prisma.feeSchedule.findUniqueOrThrow({ where: { id: v1.body.id } })).status).toBe(
      'RETIRED',
    );
    const list = expectStatus(await t.http.get(api('/admin/fee-schedules')).set(as(operator)), 200);
    expect(list.body.feeAssessmentEnabled).toBe(false);
  });
});

// ====================================================================== subscriptions

describe('Subscriptions and invoices', () => {
  async function plan(price: string) {
    const res = await t.http
      .post(api('/admin/plans'))
      .set(as(operator))
      .send({
        code: `PREMIUM_${Date.now()}`,
        name: 'Premium',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price,
        limits: { maxActiveGroups: 5, maxMembersPerGroup: 50, publicGroups: true },
      });
    return expectStatus(res, 201).body as { id: string };
  }
  const subscribe = (token: string, planId: string) =>
    t.http
      .post(api('/subscriptions'))
      .set(bearer(token))
      .set(idem())
      .send({ planId, providerCode: 'SANDBOX', payerAccount: '+251911000002' });

  it('activates only after a verified payment; invoices are owner-only; cancel needs step-up', async () => {
    const p = await plan('299.00');
    const l1 = await verifiedUser(t, 'L1_BASIC');
    const kyc = await subscribe(l1.accessToken, p.id);
    expect(kyc.status).toBe(403);
    expect(kyc.body.code).toBe('KYC_LEVEL_INSUFFICIENT');

    const u = await verifiedUser(t, 'L2_VERIFIED');
    const started = expectStatus(await subscribe(u.accessToken, p.id), 202);
    expect(started.body.subscription.status).toBe('PENDING');
    expect(started.body.invoice).toMatchObject({ status: 'OPEN', total: { amount: '299.00' } });
    expect(started.body.invoice.number).toMatch(/^INV-\d{4}-\d{6}$/);
    const busy = await subscribe(u.accessToken, p.id);
    expect(busy.status).toBe(409);
    expect(busy.body.code).toBe('PAYMENT_ALREADY_IN_PROGRESS');
    const me0 = expectStatus(await t.http.get(api('/subscriptions/me')).set(bearer(u.accessToken)), 200);
    expect(me0.body.entitlements.tier).toBe('FREE');

    const revenue = await ledger().balance(PlatformAccount.SUBSCRIPTIONS);
    const payment = await t.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: started.body.payment.paymentId },
    });
    await deliverWebhooks(t, payment.reference);
    const me = expectStatus(await t.http.get(api('/subscriptions/me')).set(bearer(u.accessToken)), 200);
    expect(me.body.subscription.status).toBe('ACTIVE');
    expect(me.body.entitlements).toMatchObject({ tier: 'PREMIUM', maxActiveGroups: 5, publicGroups: true });
    expect((await ledger().balance(PlatformAccount.SUBSCRIPTIONS)).santim - revenue.santim).toBe(29_900n);
    const inv = expectStatus(
      await t.http.get(api(`/invoices/${started.body.invoice.id}`)).set(bearer(u.accessToken)),
      200,
    );
    expect(inv.body.status).toBe('PAID');
    await t.http
      .get(api(`/invoices/${started.body.invoice.id}`))
      .set(bearer(l1.accessToken))
      .expect(404);

    const dup = await subscribe(u.accessToken, p.id);
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('SUBSCRIPTION_ALREADY_ACTIVE');

    const cancel = () =>
      t.http.post(api('/subscriptions/me/cancel')).set(bearer(u.accessToken)).send({ atPeriodEnd: true });
    expect((await cancel()).status).toBe(401);
    await stepUp(t, u);
    const cancelled = expectStatus(await cancel(), 200);
    expect(cancelled.body).toMatchObject({ status: 'ACTIVE', cancelAtPeriodEnd: true });
  });

  it('a failed payment voids the invoice and abandons the checkout', async () => {
    const p = await plan('199.01'); // sandbox: collection fails
    const u = await verifiedUser(t, 'L2_VERIFIED');
    const started = expectStatus(await subscribe(u.accessToken, p.id), 202);
    const payment = await t.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: started.body.payment.paymentId },
    });
    await deliverWebhooks(t, payment.reference);
    expect(
      (await t.prisma.subscription.findUniqueOrThrow({ where: { id: started.body.subscription.id } })).status,
    ).toBe('CANCELLED');
    expect(
      (await t.prisma.invoice.findUniqueOrThrow({ where: { id: started.body.invoice.id } })).status,
    ).toBe('VOID');
    expectStatus(await subscribe(u.accessToken, (await plan('299.00')).id), 202);
  });
});

describe('Plans as staff type them', () => {
  it('takes whole birr and simple limits, and says plainly what is wrong', async () => {
    const code = `BASIC_${Date.now()}`;
    const created = expectStatus(
      await t.http
        .post(api('/admin/plans'))
        .set(as(operator))
        .send({
          code,
          name: 'Basic',
          tier: 'PREMIUM',
          billingInterval: 'MONTHLY',
          price: '150',
          limits: { maxActiveGroups: 3 },
        }),
      201,
    );
    const row = await t.prisma.subscriptionPlan.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(row.price).toBe(15_000n);
    expect(row.limits).toEqual({ maxActiveGroups: 3 });

    const half = expectStatus(
      await t.http.post(api('/admin/plans')).set(as(operator)).send({
        code,
        name: 'Basic',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: '149.5',
        limits: {},
      }),
      201,
    );
    expect((await t.prisma.subscriptionPlan.findUniqueOrThrow({ where: { id: half.body.id } })).price).toBe(
      14_950n,
    );

    const bad = await t.http
      .post(api('/admin/plans'))
      .set(as(operator))
      .send({
        code: 'basic plan',
        name: 'Basic',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: '150 birr',
        limits: { maxMembersPerGroup: 1000 },
      });
    expect(bad.status).toBe(400);
    const messages = JSON.stringify(bad.body.errors);
    expect(messages).toContain('like BASIC');
    expect(messages).toContain('like 299 or 299.50');
    expect(messages).toContain('at most 500');
  });
});

describe('Bigger plans: more Ekubs, more money', () => {
  async function plan(name: string, price: string, limits: Record<string, unknown>) {
    const res = await t.http
      .post(api('/admin/plans'))
      .set(as(operator))
      .send({
        code: `${name.toUpperCase()}_${Date.now()}`,
        name,
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price,
        limits,
      });
    return expectStatus(res, 201).body as { id: string; limits: Record<string, unknown> };
  }
  const subscribe = (token: string, planId: string) =>
    t.http
      .post(api('/subscriptions'))
      .set(bearer(token))
      .set(idem())
      .send({ planId, providerCode: 'SANDBOX', payerAccount: '+251911000002' });
  const pay = async (paymentId: string) => {
    const payment = await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: paymentId } });
    await deliverWebhooks(t, payment.reference);
  };
  // 1000 birr × 3 members: a 3000 birr pot each round.
  const newEkub = (token: string) =>
    t.http
      .post(api('/ekubs'))
      .set(bearer(token))
      .set(idem())
      .send({
        name: 'Shiro Meda Ekub',
        visibility: 'PRIVATE',
        operatingMode: 'TRACKING',
        rules: rulesInput(),
      });

  it('caps the pot by plan, and an upgrade credits the unused days and ends the old plan', async () => {
    const basic = await plan('Basic', '150', { maxActiveGroups: 2, maxPotPerRound: '2000' });
    expect(basic.limits).toEqual({ maxActiveGroups: 2, maxPotPerRound: '2000.00' });
    const plus = await plan('Plus', '300', { maxActiveGroups: 5, maxPotPerRound: '50000' });
    const mini = await plan('Mini', '100', { maxActiveGroups: 1 });

    const u = await verifiedUser(t, 'L2_VERIFIED');
    const first = expectStatus(await subscribe(u.accessToken, basic.id), 202);
    await pay(first.body.payment.paymentId);
    const me = expectStatus(await t.http.get(api('/subscriptions/me')).set(bearer(u.accessToken)), 200);
    expect(me.body.entitlements).toMatchObject({ maxActiveGroups: 2, maxPotPerRound: { amount: '2000.00' } });

    // Too much money for Basic: the organizer is told the numbers and to choose a bigger plan.
    const over = await newEkub(u.accessToken);
    expect(over.status).toBe(400);
    const potError = over.body.errors.find((e: { code: string }) => e.code === 'POT_OVER_PLAN');
    expect(potError).toMatchObject({ field: 'rules.contributionAmount' });
    expect(potError.message).toContain('3000.00 birr');
    expect(potError.message).toContain('Choose a bigger plan');

    // A smaller plan waits until this one ends.
    const down = await subscribe(u.accessToken, mini.id);
    expect(down.status).toBe(409);
    expect(down.body.code).toBe('SUBSCRIPTION_ALREADY_ACTIVE');

    // A bigger one starts now; the unused days of Basic come off its price.
    await sandbox(t).programNext('COLLECTION', 'SUCCEED');
    const up = expectStatus(await subscribe(u.accessToken, plus.id), 202);
    const subtotal = Number(up.body.invoice.subtotal.amount);
    expect(subtotal).toBeGreaterThanOrEqual(150);
    expect(subtotal).toBeLessThan(151);
    const lines = (await t.prisma.invoice.findUniqueOrThrow({ where: { id: up.body.invoice.id } }))
      .lines as Array<{ description: string }>;
    expect(lines.map((l) => l.description)).toContain('Unused days of Basic');
    // Until it is paid, Basic is still the plan shown.
    const during = expectStatus(await t.http.get(api('/subscriptions/me')).set(bearer(u.accessToken)), 200);
    expect(during.body.subscription).toMatchObject({ status: 'ACTIVE', plan: { name: 'Basic' } });

    await pay(up.body.payment.paymentId);
    const after = expectStatus(await t.http.get(api('/subscriptions/me')).set(bearer(u.accessToken)), 200);
    expect(after.body.subscription).toMatchObject({ status: 'ACTIVE', plan: { name: 'Plus' } });
    expect(after.body.entitlements).toMatchObject({
      maxActiveGroups: 5,
      maxPotPerRound: { amount: '50000.00' },
    });
    expect(
      (await t.prisma.subscription.findUniqueOrThrow({ where: { id: first.body.subscription.id } })).status,
    ).toBe('CANCELLED');
    expect(
      await t.prisma.subscription.count({
        where: { userId: u.userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
      }),
    ).toBe(1);

    expectStatus(await newEkub(u.accessToken), 201);
  });

  it('refuses a pot limit that is not birr, with an example', async () => {
    const bad = await t.http
      .post(api('/admin/plans'))
      .set(as(operator))
      .send({
        code: `POT_${Date.now()}`,
        name: 'Pot',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: '100',
        limits: { maxPotPerRound: '50,000 birr' },
      });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body.errors)).toContain('like 50000');
  });
});
