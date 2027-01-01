import { AuditService } from '../../src/modules/audit/audit.service';
import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { Accounts } from '../../src/modules/ledger/domain/accounts';
import { PayoutExecution } from '../../src/modules/payouts/application/payout-execution';
import { RoundProgress } from '../../src/modules/payouts/application/round-progress';
import { expectStatus, idem, stepUp } from '../helpers/ekub';
import {
  activeGroup,
  ActiveGroup,
  api,
  CUSTODY_ENV,
  deliverWebhooks,
  obligationOf,
  payments,
  sandbox,
  startPayment,
} from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  RegisteredUser,
  resetRateLimits,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp(CUSTODY_ENV);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
  await t.redis.del('sandbox:program:DISBURSEMENT', 'sandbox:program:COLLECTION');
});

const ledger = () => t.app.get(LedgerService);
const execution = () => t.app.get(PayoutExecution);

/** Every member pays round 1 through the sandbox and the round reaches PAYOUT_PENDING. */
async function custodialRoundReady(amount = '1000.00', rules: Record<string, unknown> = {}) {
  const g = await activeGroup(t, { custodial: true, rules: { contributionAmount: amount, ...rules } });
  for (const m of g.members) {
    const { ob, res } = await startPayment(t, g, m);
    expectStatus(res, 202);
    const p = await t.prisma.paymentTransaction.findFirstOrThrow({ where: { obligationId: ob.id } });
    await deliverWebhooks(t, p.reference);
  }
  // Everyone paid: the round moves to PAYOUT_PENDING right away (the worker may be first).
  expect(['COLLECTION_COMPLETE', 'PAYOUT_PENDING']).toContain(
    (await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status,
  );
  await t.app.get(RoundProgress).advance();
  expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
    'PAYOUT_PENDING',
  );
  return g;
}

async function recipientOf(g: ActiveGroup): Promise<RegisteredUser> {
  const round = await t.prisma.round.findUniqueOrThrow({
    where: { id: g.roundId },
    include: { recipient: true },
  });
  return g.members.find((m) => m.userId === round.recipient!.userId)!;
}

async function requestPayout(g: ActiveGroup, body: Record<string, unknown> = {}) {
  return t.http
    .post(api('/payouts'))
    .set(bearer(g.organizer.accessToken))
    .set(idem())
    .send({ roundId: g.roundId, ...body });
}

async function approve(staffToken: string, requestId: string) {
  return t.http
    .post(api(`/admin/payouts/${requestId}/approve`))
    .set(bearer(staffToken))
    .set(idem())
    .send({ note: 'Checked against the pool' });
}

async function attemptOf(requestId: string, statuses: string[]) {
  return waitFor(async () => {
    const p = await t.prisma.payout.findFirst({
      where: { payoutRequestId: requestId },
      include: { paymentTransaction: true },
      orderBy: { attemptNumber: 'desc' },
    });
    return p && statuses.includes(p.status) ? p : null;
  });
}

// ====================================================================== PO-01

describe('PO-01 eligible custodial payout end to end', () => {
  it('reserves, submits, confirms from provider evidence; balances return to zero; round COMPLETED', async () => {
    const g = await custodialRoundReady();
    const recipient = await recipientOf(g);
    const created = expectStatus(await requestPayout(g), 201);
    expect(created.body).toMatchObject({
      status: 'PENDING_APPROVAL',
      requiredApprovals: 1,
      amount: { amount: '3000.00' },
    });
    expect(created.body.eligibilitySnapshot.checks.every((c: { passed: boolean }) => c.passed)).toBe(true);

    const approver = await createStaff(t, 'FINANCE_APPROVER');
    const approved = expectStatus(await approve(approver.accessToken, created.body.id), 200);
    expect(approved.body.status).toBe('APPROVED');
    // Approval does not mark anything paid.
    expect(
      await t.prisma.payout.count({ where: { payoutRequestId: created.body.id, status: 'CONFIRMED' } }),
    ).toBe(0);

    await execution().execute(created.body.id);
    const attempt = await attemptOf(created.body.id, ['SUBMITTED']);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(0n);
    expect((await ledger().balance(Accounts.payoutsInTransit('SANDBOX'))).santim).toBeGreaterThanOrEqual(
      300_000n,
    );
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
      'PAYOUT_IN_PROGRESS',
    );

    const inTransitBefore = await ledger().balance(Accounts.payoutsInTransit('SANDBOX'));
    await deliverWebhooks(t, attempt.paymentTransaction!.reference);
    const done = await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(done.status).toBe('CONFIRMED');
    expect(done.reserveLedgerTxnId && done.settleLedgerTxnId).toBeTruthy();
    const inTransitAfter = await ledger().balance(Accounts.payoutsInTransit('SANDBOX'));
    expect(inTransitBefore.santim - inTransitAfter.santim).toBe(300_000n);
    expect((await t.prisma.payoutRequest.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe(
      'COMPLETED',
    );
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe('COMPLETED');

    const view = await t.http
      .get(api(`/payouts/${created.body.id}`))
      .set(bearer(recipient.accessToken))
      .expect(200);
    expect(view.body.approvals).toEqual([
      expect.objectContaining({ role: 'FINANCE_APPROVER', decision: 'APPROVE' }),
    ]);
    expect(JSON.stringify(view.body)).not.toContain(approver.userId);
    expect(view.body.attempts[0].providerReferenceMasked).toMatch(/^\*{4}.{4}$/);
    const outsider = g.members.find((m) => m.userId !== recipient.userId && m.userId !== g.organizer.userId)!;
    await t.http
      .get(api(`/payouts/${created.body.id}`))
      .set(bearer(outsider.accessToken))
      .expect(404);
  });
});

// ====================================================================== PO-02

describe('PO-02 ineligible payouts', () => {
  it('refuses with the failed checks; tracking direct groups have no payout object', async () => {
    const g = await activeGroup(t, { custodial: true });
    const early = await requestPayout(g);
    expect(early.status).toBe(422);
    expect(early.body.code).toBe('PAYOUT_NOT_ELIGIBLE');
    expect(early.body.failedChecks).toEqual(
      expect.arrayContaining([
        'ROUND_COLLECTION_COMPLETE',
        'SHORTFALL_POLICY_SATISFIED',
        'POOL_BALANCE_SUFFICIENT',
      ]),
    );
    const view = await t.http
      .get(api(`/rounds/${g.roundId}/payout-eligibility`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(view.body.eligible).toBe(false);
    expect(view.body.checks.map((c: { code: string }) => c.code)).toContain('PAYOUT_ACCOUNT_ACTIVE');
    await t.http
      .get(api(`/rounds/${g.roundId}/payout-eligibility`))
      .set(bearer(g.members[1]!.accessToken))
      .expect(403);
    // A member who is not the organizer cannot request.
    const notOrganizer = await t.http
      .post(api('/payouts'))
      .set(bearer(g.members[1]!.accessToken))
      .set(idem())
      .send({ roundId: g.roundId });
    expect(notOrganizer.status).toBe(403);

    const tracking = await activeGroup(t);
    const direct = await requestPayout(tracking);
    expect(direct.status).toBe(422);
    expect(direct.body.code).toBe('PAYOUT_NOT_APPLICABLE');
  });

  it('once everyone has paid, the pot goes out before the scheduled payout time', async () => {
    const g = await custodialRoundReady();
    await t.prisma.round.update({
      where: { id: g.roundId },
      data: { scheduledPayoutAt: new Date(Date.now() + 86_400_000) },
    });
    const view = await t.http
      .get(api(`/rounds/${g.roundId}/payout-eligibility`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(view.body.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'SCHEDULED_DATE_REACHED', passed: true })]),
    );
    expectStatus(await requestPayout(g), 201);
  });
});

// ====================================================================== PO-03

describe('PO-03 unauthorized approval', () => {
  it('only an independent finance approver may approve; the database enforces it too', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const recipient = await recipientOf(g);

    // Customers (organizer, recipient) cannot reach staff routes.
    expect([401, 403]).toContain((await approve(g.organizer.accessToken, created.body.id)).status);
    expect([401, 403]).toContain((await approve(recipient.accessToken, created.body.id)).status);
    // Wrong staff role.
    const operator = await createStaff(t, 'FINANCE_OPERATOR');
    expect((await approve(operator.accessToken, created.body.id)).status).toBe(403);

    // A staff maker cannot check their own request.
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    await t.prisma.payoutRequest.update({
      where: { id: created.body.id },
      data: { requestedById: approver.userId },
    });
    const own = await approve(approver.accessToken, created.body.id);
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('MAKER_CHECKER_VIOLATION');

    // Direct inserts are refused by the trigger: requester, and recipient.
    await expect(
      t.prisma.payoutApproval.create({
        data: {
          payoutRequestId: created.body.id,
          approverId: approver.userId,
          decision: 'APPROVE',
          stepUpVerified: true,
        },
      }),
    ).rejects.toThrow(/Maker-checker/);
    await expect(
      t.prisma.payoutApproval.create({
        data: {
          payoutRequestId: created.body.id,
          approverId: recipient.userId,
          decision: 'APPROVE',
          stepUpVerified: true,
        },
      }),
    ).rejects.toThrow(/Conflict of interest/);
    expect((await t.prisma.payoutRequest.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe(
      'PENDING_APPROVAL',
    );
  });
});

// ====================================================================== PO-04

describe('PO-04 duplicate payout execution', () => {
  it('a double click, parallel workers and job replays make one attempt and one reservation', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const again = await requestPayout(g);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('PAYOUT_ALREADY_REQUESTED');

    const approver = await createStaff(t, 'FINANCE_APPROVER');
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    const second = await approve(approver.accessToken, created.body.id);
    expect(second.status).toBe(409);

    await Promise.all([1, 2, 3, 4].map(() => execution().execute(created.body.id)));
    await execution().sweep();
    await attemptOf(created.body.id, ['SUBMITTED', 'CONFIRMED']);
    const attempts = await t.prisma.payout.findMany({ where: { payoutRequestId: created.body.id } });
    expect(attempts).toHaveLength(1);
    expect(
      await t.prisma.ledgerTransaction.count({
        where: { idempotencyKey: `payout-reserve:${attempts[0]!.id}` },
      }),
    ).toBe(1);
    expect(
      await t.prisma.paymentTransaction.count({ where: { payout: { payoutRequestId: created.body.id } } }),
    ).toBe(1);
  });
});

// ====================================================================== PO-05

describe('PO-05 provider-confirmed failure', () => {
  it('releases the reservation; request FAILED; round PAYOUT_PENDING; retry needs a new approval', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    await sandbox(t).programNext('DISBURSEMENT', 'FAIL');
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    await execution().execute(created.body.id);
    const attempt = await attemptOf(created.body.id, ['SUBMITTED']);
    await deliverWebhooks(t, attempt.paymentTransaction!.reference);

    const failed = await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(failed.status).toBe('FAILED');
    expect(failed.releaseLedgerTxnId).toBeTruthy();
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(300_000n);
    expect((await t.prisma.payoutRequest.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe(
      'FAILED',
    );
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
      'PAYOUT_PENDING',
    );

    const operator = await createStaff(t, 'FINANCE_OPERATOR');
    const retry = await t.http
      .post(api(`/admin/payouts/${created.body.id}/retry`))
      .set(bearer(operator.accessToken))
      .set(idem())
      .expect(201);
    expect(retry.body).toMatchObject({ status: 'PENDING_APPROVAL', requestedById: operator.userId });
    expect(retry.body.id).not.toBe(created.body.id);
  });

  it('a refusal at submission is a confirmed failure too', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    await sandbox(t).programNext('DISBURSEMENT', 'REJECT');
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    await execution().execute(created.body.id);
    await attemptOf(created.body.id, ['FAILED']);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(300_000n);
  });
});

// ====================================================================== PO-06

describe('PO-06 unconfirmed payout', () => {
  it('stays SUBMITTED, is never resent, and needs review after the SLA', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    await sandbox(t).programNext('DISBURSEMENT', 'DELAYED'); // initiation times out: unknown outcome
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    await execution().execute(created.body.id);
    const attempt = await attemptOf(created.body.id, ['SUBMITTED']);
    expect(attempt.paymentTransaction!.providerStatusRaw).toBe('INITIATION_UNCONFIRMED');

    await sandbox(t).setStatus(attempt.paymentTransaction!.reference, 'PENDING');
    await t.redis.del(`payout-poll:${attempt.id}`);
    await execution().pollSubmitted();
    await execution().sweep();
    expect((await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } })).status).toBe('SUBMITTED');

    await t.prisma.payout.update({
      where: { id: attempt.id },
      data: { submittedAt: new Date(Date.now() - 25 * 3_600_000) },
    });
    await t.redis.del(`payout-poll:${attempt.id}`);
    await execution().pollSubmitted();
    // The delayed provider answers on the second query: evidence, not a resend, resolves it.
    const flagged = await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(['NEEDS_REVIEW', 'CONFIRMED']).toContain(flagged.status);
    expect(await t.prisma.payout.count({ where: { payoutRequestId: created.body.id } })).toBe(1);
  });

  it('a payout that never resolves is flagged after the SLA without a second attempt', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    await sandbox(t).programNext('DISBURSEMENT', 'NEVER');
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    await execution().execute(created.body.id);
    const attempt = await attemptOf(created.body.id, ['SUBMITTED']);
    await t.prisma.payout.update({
      where: { id: attempt.id },
      data: { submittedAt: new Date(Date.now() - 25 * 3_600_000) },
    });
    await t.redis.del(`payout-poll:${attempt.id}`);
    await execution().pollSubmitted();
    await execution().sweep();
    expect((await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } })).status).toBe(
      'NEEDS_REVIEW',
    );
    expect(await t.prisma.payout.count({ where: { payoutRequestId: created.body.id } })).toBe(1);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(0n); // still reserved
    const risk = await t.prisma.riskEvent.findMany({
      where: { type: 'PAYOUT_UNCONFIRMED_SLA', groupId: g.id },
    });
    expect(risk).toHaveLength(1);
  });
});

// ====================================================================== PO-07

describe('PO-07 provider reversal of a confirmed payout', () => {
  it('reverses the settlement, returns the money to the pool and reopens the round', async () => {
    const g = await custodialRoundReady();
    const created = expectStatus(await requestPayout(g), 201);
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    expectStatus(await approve(approver.accessToken, created.body.id), 200);
    await execution().execute(created.body.id);
    const attempt = await attemptOf(created.body.id, ['SUBMITTED', 'CONFIRMED']);
    await deliverWebhooks(t, attempt.paymentTransaction!.reference);
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe('COMPLETED');

    await sandbox(t).setStatus(attempt.paymentTransaction!.reference, 'REVERSED');
    await payments(t).verify(attempt.paymentTransactionId!, 'STATUS_POLL');
    const reversed = await t.prisma.payout.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(reversed.status).toBe('REVERSED');
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(300_000n);
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
      'PAYOUT_PENDING',
    );
    expect((await t.prisma.payoutRequest.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe(
      'FAILED',
    );
    expect(
      await t.prisma.ledgerTransaction.count({
        where: { type: 'REVERSAL', reversesTransactionId: reversed.settleLedgerTxnId! },
      }),
    ).toBe(1);
    expect(
      await t.prisma.outboxEvent.count({ where: { aggregateId: attempt.id, eventType: 'payout.reversed' } }),
    ).toBe(1);
    // The round can be paid again.
    expectStatus(await requestPayout(g), 201);
  });
});

// ====================================================================== PO-08

describe('PO-08 dual approval above the threshold', () => {
  it('needs two distinct approvers', async () => {
    const g = await custodialRoundReady('30000.00');
    const recipient = await recipientOf(g);
    await t.prisma.user.update({ where: { id: recipient.userId }, data: { kycLevel: 'L2_VERIFIED' } });
    const created = expectStatus(await requestPayout(g), 201);
    expect(created.body.requiredApprovals).toBe(2);
    const a1 = await createStaff(t, 'FINANCE_APPROVER');
    const a2 = await createStaff(t, 'FINANCE_APPROVER');
    const first = expectStatus(await approve(a1.accessToken, created.body.id), 200);
    expect(first.body.status).toBe('PENDING_APPROVAL');
    const same = await approve(a1.accessToken, created.body.id);
    expect(same.status).toBe(403);
    expect(same.body.code).toBe('MAKER_CHECKER_VIOLATION');
    const second = expectStatus(await approve(a2.accessToken, created.body.id), 200);
    expect(second.body.status).toBe('APPROVED');
    expect(second.body.approvals).toHaveLength(2);
  });

  it('above the KYC threshold an L1 recipient is not eligible', async () => {
    const g = await custodialRoundReady('30000.00');
    const res = await requestPayout(g);
    expect(res.status).toBe(422);
    expect(res.body.failedChecks).toEqual(['RECIPIENT_KYC_LEVEL']);
  });
});

// ====================================================================== PO-09

describe('PO-09 payout account cooldown and security holds', () => {
  it('a payout account in cooldown makes the payout ineligible', async () => {
    const g = await custodialRoundReady();
    const recipient = await recipientOf(g);
    await t.prisma.payoutAccount.updateMany({
      where: { userId: recipient.userId },
      data: { status: 'PENDING_COOLDOWN', cooldownUntil: new Date(Date.now() + 86_400_000) },
    });
    const res = await requestPayout(g);
    expect(res.status).toBe(422);
    expect(res.body.failedChecks).toEqual(['PAYOUT_ACCOUNT_ACTIVE']);
  });

  it('a recent phone change holds payouts; the hold is re-checked at approval', async () => {
    const g = await custodialRoundReady();
    const recipient = await recipientOf(g);
    const created = expectStatus(await requestPayout(g), 201);
    await t.app.get(AuditService).recordStandalone({
      actorType: 'CUSTOMER',
      actorId: recipient.userId,
      action: 'user.phone_changed',
      resourceType: 'user',
      resourceId: recipient.userId,
      outcome: 'SUCCESS',
    });
    const approver = await createStaff(t, 'FINANCE_APPROVER');
    const res = await approve(approver.accessToken, created.body.id);
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'PAYOUT_NO_LONGER_ELIGIBLE', failedChecks: ['NO_SECURITY_HOLD'] });
  });
});

// ====================================================================== PO-10

describe('PO-10 tracking payout through the organizer', () => {
  async function organizerCollectedRoundReady() {
    const g = await activeGroup(t, { rules: { contributionCollector: 'ORGANIZER' } });
    // The pool goes to members[1] in round 1.
    const rcpt = await t.prisma.membership.findFirstOrThrow({
      where: { groupId: g.id, userId: g.members[1]!.userId },
    });
    await t.prisma.round.update({ where: { id: g.roundId }, data: { recipientMembershipId: rcpt.id } });
    for (let i = 0; i < g.members.length; i++) {
      const payer = g.members[i]!;
      const ob = await obligationOf(t, g.roundId, payer);
      const rec = expectStatus(
        await t.http
          .post(api(`/contributions/${ob.id}/off-platform`))
          .set(bearer(payer.accessToken))
          .set(idem())
          .send({ method: 'CASH', paidAt: new Date().toISOString() }),
        201,
      );
      // The organizer collects: their own share never leaves them, so it is confirmed at once.
      if (payer.userId === g.organizer.userId) {
        expect(rec.body.status).toBe('CONFIRMED');
        continue;
      }
      const attester = g.organizer;
      expectStatus(
        await t.http
          .post(api(`/contribution-records/${rec.body.id}/attest`))
          .set(bearer(attester.accessToken))
          .set(idem())
          .send({ decision: 'CONFIRM' }),
        200,
      );
    }
    await t.prisma.round.update({
      where: { id: g.roundId },
      data: { scheduledPayoutAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundProgress).advance();
    return { g, recipient: g.members[1]! };
  }

  it('the organizer declares the hand-over; the recipient confirms and the round completes', async () => {
    const { g, recipient } = await organizerCollectedRoundReady();
    const missing = await requestPayout(g);
    expect(missing.status).toBe(400);
    const created = expectStatus(
      await requestPayout(g, { declaration: { method: 'CASH', handedOverAt: new Date().toISOString() } }),
      201,
    );
    expect(created.body.status).toBe('EXECUTING');
    expect(created.body.attempts[0].status).toBe('AWAITING_RECIPIENT_CONFIRMATION');
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
      'PAYOUT_IN_PROGRESS',
    );

    const confirm = (u: RegisteredUser, body: Record<string, unknown>) =>
      t.http
        .post(api(`/payouts/${created.body.id}/confirm-receipt`))
        .set(bearer(u.accessToken))
        .set(idem())
        .send(body);
    // Step-up is required, and only the recipient may confirm.
    expect((await confirm(recipient, { decision: 'CONFIRM', receivedAmount: '3000.00' })).status).toBe(401);
    await stepUp(t, g.organizer);
    expect((await confirm(g.organizer, { decision: 'CONFIRM', receivedAmount: '3000.00' })).status).toBe(404);
    await stepUp(t, recipient);
    const ok = expectStatus(
      await confirm(recipient, { decision: 'CONFIRM', receivedAmount: '3000.00', method: 'CASH' }),
      200,
    );
    expect(ok.body.status).toBe('COMPLETED');
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe('COMPLETED');
    expect((await ledger().balance(Accounts.trackingPool(g.id))).santim).toBe(0n);
  });

  it('a denial opens a dispute and keeps the round in progress', async () => {
    const { g, recipient } = await organizerCollectedRoundReady();
    const created = expectStatus(
      await requestPayout(g, {
        declaration: { method: 'MOBILE_MONEY_P2P', handedOverAt: new Date().toISOString() },
      }),
      201,
    );
    await stepUp(t, recipient);
    const denied = expectStatus(
      await t.http
        .post(api(`/payouts/${created.body.id}/confirm-receipt`))
        .set(bearer(recipient.accessToken))
        .set(idem())
        .send({ decision: 'DENY', note: 'Nothing received' }),
      200,
    );
    expect(denied.body.attempts[0].status).toBe('NEEDS_REVIEW');
    const dispute = await t.prisma.dispute.findFirstOrThrow({
      where: { payoutId: denied.body.attempts[0].id },
    });
    expect(dispute).toMatchObject({
      category: 'PAYOUT_NOT_RECEIVED',
      raisedById: recipient.userId,
      status: 'OPEN',
    });
    expect(dispute.referenceCode).toMatch(/^DSP-[A-Z0-9]{8}$/);
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status).toBe(
      'PAYOUT_IN_PROGRESS',
    );
    expect((await ledger().balance(Accounts.trackingPool(g.id))).santim).toBe(300_000n);
  });
});
