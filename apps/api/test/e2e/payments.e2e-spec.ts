import { RoundsService } from '../../src/modules/ekub/application/rounds.service';
import { ContributionsService } from '../../src/modules/contributions/application/contributions.service';
import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { Accounts, PlatformAccount } from '../../src/modules/ledger/domain/accounts';
import { expectStatus, idem } from '../helpers/ekub';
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
import { bearer, createTestApp, resetRateLimits, TestApp } from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp(CUSTODY_ENV);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const ledger = () => t.app.get(LedgerService);

async function custodialGroup(amount = '1000.00', rules: Record<string, unknown> = {}): Promise<ActiveGroup> {
  return activeGroup(t, { custodial: true, rules: { contributionAmount: amount, ...rules } });
}

async function paymentByObligation(obligationId: string) {
  return t.prisma.paymentTransaction.findFirstOrThrow({
    where: { obligationId },
    orderBy: { createdAt: 'desc' },
  });
}

async function journalsFor(paymentId: string) {
  return t.prisma.ledgerTransaction.findMany({
    where: { sourceId: paymentId },
    include: { entries: true },
  });
}

function balanced(entries: Array<{ direction: string; amount: bigint }>): boolean {
  const dr = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amount, 0n);
  const cr = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amount, 0n);
  return dr === cr && dr > 0n;
}

// ====================================================================== PAY-01

describe('PAY-01 successful verified payment', () => {
  it('settles the obligation with a PROVIDER_VERIFIED contribution, a balanced journal and a receipt', async () => {
    const g = await custodialGroup();
    const payer = g.members[1]!;
    const { ob, res } = await startPayment(t, g, payer);
    expectStatus(res, 202);
    expect(res.body).toMatchObject({ status: 'PENDING_PROVIDER', nextAction: { type: 'USSD_PUSH' } });
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('PROCESSING');

    const payment = await paymentByObligation(ob.id);
    expect(payment.totalAmount).toBe(100_000n);
    // Nothing is settled before verification.
    expect(await t.prisma.contribution.count({ where: { obligationId: ob.id } })).toBe(0);

    expect(await deliverWebhooks(t, payment.reference)).toEqual([200]);

    const after = await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } });
    expect(after.status).toBe('SUCCEEDED');
    expect(after.verifiedAt).not.toBeNull();
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('SETTLED');
    const contribution = await t.prisma.contribution.findFirstOrThrow({ where: { obligationId: ob.id } });
    expect(contribution).toMatchObject({ status: 'CONFIRMED', evidenceClass: 'PROVIDER_VERIFIED' });

    const journals = await journalsFor(payment.id);
    expect(journals).toHaveLength(1);
    expect(balanced(journals[0]!.entries)).toBe(true);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(100_000n);

    const receipt = await t.http
      .get(api(`/contributions/${ob.id}/receipt`))
      .set(bearer(payer.accessToken))
      .expect(200);
    expect(receipt.body).toMatchObject({
      type: 'CONTRIBUTION',
      evidenceClass: 'PROVIDER_VERIFIED',
      amount: { amount: '1000.00', currency: 'ETB' },
      paymentReference: payment.reference,
      ledgerTransactionId: journals[0]!.id,
    });
    expect(receipt.body.issuedAtEthiopian).toMatch(/^[A-Z][a-z]+ \d{1,2}, \d{4} · \d{2}:\d{2}$/);
    expect(receipt.body.providerReferenceMasked).toMatch(/^\*{4}.{4}$/);
    const verified = await t.http.get(receipt.body.verificationPath).expect(200);
    expect(verified.body).toMatchObject({ valid: true, receiptNumber: receipt.body.receiptNumber });
    expect(JSON.stringify(verified.body)).not.toContain(payer.userId);
    const forged = receipt.body.verificationPath.replace(/.$/, (c: string) => (c === '0' ? '1' : '0'));
    expect((await t.http.get(forged).expect(200)).body.valid).toBe(false);

    // A third party cannot read the obligation, its receipt or the payment.
    const stranger = g.members[2]!;
    await t.http
      .get(api(`/contributions/${ob.id}`))
      .set(bearer(stranger.accessToken))
      .expect(404);
    await t.http
      .get(api(`/contributions/${ob.id}/receipt`))
      .set(bearer(stranger.accessToken))
      .expect(404);
    await t.http
      .get(api(`/payments/${payment.id}`))
      .set(bearer(stranger.accessToken))
      .expect(404);
    const own = await t.http
      .get(api(`/payments/${payment.id}`))
      .set(bearer(payer.accessToken))
      .expect(200);
    expect(own.body).toMatchObject({ status: 'SUCCEEDED', total: { amount: '1000.00' } });

    expect(
      await t.prisma.outboxEvent.count({
        where: { aggregateId: contribution.id, eventType: 'contribution.confirmed' },
      }),
    ).toBe(1);
  });
});

// ====================================================================== PAY-02

describe('PAY-02 failed payment', () => {
  it('marks the payment FAILED, returns the obligation to DUE and posts nothing', async () => {
    const g = await custodialGroup('1000.01');
    const payer = g.members[1]!;
    const { ob, res } = await startPayment(t, g, payer);
    expectStatus(res, 202);
    const payment = await paymentByObligation(ob.id);
    await deliverWebhooks(t, payment.reference);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'FAILED',
    );
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('DUE');
    expect(await journalsFor(payment.id)).toHaveLength(0);
    expect(await t.prisma.contribution.count({ where: { obligationId: ob.id } })).toBe(0);

    // The member can try again.
    const retry = await startPayment(t, g, payer);
    expectStatus(retry.res, 202);
  });

  it('a provider refusal at initiation fails at once and releases the obligation', async () => {
    const g = await custodialGroup('1000.06');
    const payer = g.members[1]!;
    const { res } = await startPayment(t, g, payer);
    expectStatus(res, 202);
    expect(res.body.status).toBe('FAILED');
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('DUE');
  });
});

// ====================================================================== PAY-03

describe('PAY-03 duplicate webhook', () => {
  it('stores the delivery once, counts the repeat and settles once', async () => {
    const g = await custodialGroup('1000.03');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    expect(await deliverWebhooks(t, payment.reference)).toEqual([200, 200]);
    const hooks = await t.prisma.paymentWebhook.findMany({ where: { paymentTransactionId: payment.id } });
    expect(hooks).toHaveLength(1);
    expect(hooks[0]).toMatchObject({ status: 'PROCESSED', attempts: 2, signatureValid: true });
    // Re-running the processing job changes nothing.
    await t.app.get(ContributionsService);
    await payments(t).verify(payment.id, 'WEBHOOK');
    expect(await t.prisma.contribution.count({ where: { obligationId: ob.id, status: 'CONFIRMED' } })).toBe(
      1,
    );
    expect(await journalsFor(payment.id)).toHaveLength(1);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(100_003n);
  });
});

// ====================================================================== PAY-04

describe('PAY-04 duplicate payment request', () => {
  it('replays the same key and refuses a second payment while one is in flight', async () => {
    const g = await custodialGroup('1000.05'); // stays pending at the provider
    const payer = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, payer);
    const key = idem();
    const send = (k: Record<string, string>) =>
      t.http
        .post(api(`/contributions/${ob.id}/pay`))
        .set(bearer(payer.accessToken))
        .set(k)
        .send({ providerCode: 'SANDBOX' });
    const first = expectStatus(await send(key), 202);
    const replay = expectStatus(await send(key), 202);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body.paymentId).toBe(first.body.paymentId);

    const second = await send(idem());
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({
      code: 'PAYMENT_ALREADY_IN_PROGRESS',
      paymentId: first.body.paymentId,
    });
    expect(await t.prisma.paymentTransaction.count({ where: { obligationId: ob.id } })).toBe(1);
  });

  it('the database refuses a second active collection for one obligation', async () => {
    const g = await custodialGroup('1000.05');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const p = await paymentByObligation(ob.id);
    await expect(
      t.prisma.paymentTransaction.create({
        data: {
          reference: `DEP-${'F'.repeat(20)}`,
          providerId: p.providerId,
          direction: 'COLLECTION',
          purpose: 'CONTRIBUTION',
          status: 'CREATED',
          amount: p.amount,
          totalAmount: p.totalAmount,
          obligationId: ob.id,
          idempotencyScope: 'test',
          idempotencyKey: 'dup',
        },
      }),
    ).rejects.toThrow();
  });
});

// ====================================================================== PAY-05

describe('PAY-05 incorrect amount reported by the provider', () => {
  it('goes to NEEDS_REVIEW with a suspense journal and a risk event; the obligation stays unsettled', async () => {
    const g = await custodialGroup('1000.04');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    const suspenseBefore = await ledger().balance(PlatformAccount.SUSPENSE);
    await deliverWebhooks(t, payment.reference);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'NEEDS_REVIEW',
    );
    const suspenseAfter = await ledger().balance(PlatformAccount.SUSPENSE);
    expect(suspenseAfter.santim - suspenseBefore.santim).toBe(100_004n - 100n);
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('PROCESSING');
    expect(await t.prisma.contribution.count({ where: { obligationId: ob.id } })).toBe(0);
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(0n);
    const risk = await t.prisma.riskEvent.findMany({ where: { type: 'PAYMENT_AMOUNT_MISMATCH' } });
    expect(risk.some((r) => (r.details as { paymentId?: string }).paymentId === payment.id)).toBe(true);
  });
});

// ====================================================================== PAY-06

describe('PAY-06 late contribution', () => {
  it('settles with isLate and pays the late fee into the group pool', async () => {
    const g = await custodialGroup('1000.00', { lateFee: { type: 'FIXED', amount: '50.00' } });
    const payer = g.members[1]!;
    const past = new Date(Date.now() - 60_000);
    await t.prisma.contributionObligation.updateMany({
      where: { roundId: g.roundId },
      data: { graceEndsAt: past },
    });
    await t.app.get(RoundsService).evaluateDeadlines();
    const overdue = await obligationOf(t, g.roundId, payer);
    expect(overdue).toMatchObject({ status: 'OVERDUE', lateFeeDue: 5_000n });

    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    expect(payment.totalAmount).toBe(105_000n);
    await deliverWebhooks(t, payment.reference);
    expect(await obligationOf(t, g.roundId, payer)).toMatchObject({ status: 'SETTLED', isLate: true });
    expect((await ledger().balance(Accounts.custodyPool(g.id))).santim).toBe(105_000n);
    const types = (await journalsFor(payment.id)).map((j) => j.type).sort();
    expect(types).toEqual(['CONTRIBUTION_RECEIVED', 'LATE_FEE_RECEIVED']);
  });
});

// ====================================================================== PAY-08

describe('PAY-08 webhook says success, status query says pending', () => {
  it('stays PENDING_PROVIDER', async () => {
    const g = await custodialGroup('1000.07');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    await deliverWebhooks(t, payment.reference);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'PENDING_PROVIDER',
    );
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('PROCESSING');
    expect(await journalsFor(payment.id)).toHaveLength(0);
  });
});

// ====================================================================== PAY-09

describe('PAY-09 FAILED arrives after SUCCEEDED', () => {
  it('never regresses; the contradiction is recorded', async () => {
    const g = await custodialGroup();
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    await deliverWebhooks(t, payment.reference);
    await deliverWebhooks(t, payment.reference, { claimedStatus: 'FAILED' });
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'SUCCEEDED',
    );
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('SETTLED');
    const risk = await t.prisma.riskEvent.findMany({ where: { type: 'PAYMENT_EVIDENCE_CONTRADICTION' } });
    expect(risk.some((r) => (r.details as { paymentId?: string }).paymentId === payment.id)).toBe(true);
    expect(await journalsFor(payment.id)).toHaveLength(1);
  });
});

// ====================================================================== PAY-10

describe('PAY-10 late success after EXPIRED', () => {
  it('goes to NEEDS_REVIEW with suspense and never settles automatically', async () => {
    const g = await custodialGroup('1000.05');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    await t.prisma.paymentTransaction.update({
      where: { id: payment.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await payments(t).expireStale();
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'EXPIRED',
    );
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('DUE');

    const suspenseBefore = await ledger().balance(PlatformAccount.SUSPENSE);
    await sandbox(t).setStatus(payment.reference, 'SUCCEEDED');
    await deliverWebhooks(t, payment.reference);
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'NEEDS_REVIEW',
    );
    expect((await ledger().balance(PlatformAccount.SUSPENSE)).santim - suspenseBefore.santim).toBe(100_005n);
    expect((await obligationOf(t, g.roundId, payer)).status).toBe('DUE');
    expect(await t.prisma.contribution.count({ where: { obligationId: ob.id } })).toBe(0);
  });
});

// ====================================================================== PAY-11

describe('PAY-11 client-supplied amount or status is ignored', () => {
  it('rejects extra fields and computes the amount server-side', async () => {
    const g = await custodialGroup();
    const payer = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, payer);
    const res = await t.http
      .post(api(`/contributions/${ob.id}/pay`))
      .set(bearer(payer.accessToken))
      .set(idem())
      .send({ providerCode: 'SANDBOX', amount: '1.00' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    await t.http
      .post(api(`/contributions/${ob.id}/pay`))
      .set(bearer(payer.accessToken))
      .set(idem())
      .send({ providerCode: 'SANDBOX', status: 'SUCCEEDED' })
      .expect(400);
    // A refresh asks the provider; a client claim in the body is ignored.
    const pending = await custodialGroup('1000.05');
    const { res: started } = await startPayment(t, pending, pending.members[1]!);
    const claimed = await t.http
      .post(api(`/payments/${started.body.paymentId}/refresh-status`))
      .set(bearer(pending.members[1]!.accessToken))
      .send({ status: 'SUCCEEDED', amount: '1.00' })
      .expect(200);
    expect(claimed.body).toMatchObject({ status: 'PENDING_PROVIDER', total: { amount: '1000.05' } });

    // Tracking groups cannot use the provider flow, custodial groups cannot record off-platform.
    const tracking = await activeGroup(t);
    const tob = await obligationOf(t, tracking.roundId, tracking.members[1]!);
    const r1 = await t.http
      .post(api(`/contributions/${tob.id}/pay`))
      .set(bearer(tracking.members[1]!.accessToken))
      .set(idem())
      .send({ providerCode: 'SANDBOX' })
      .expect(422);
    expect(r1.body.code).toBe('OPERATING_MODE_TRACKING');
    const cob = await obligationOf(t, g.roundId, g.members[2]!);
    const r2 = await t.http
      .post(api(`/contributions/${cob.id}/off-platform`))
      .set(bearer(g.members[2]!.accessToken))
      .set(idem())
      .send({ method: 'CASH', paidAt: new Date().toISOString() })
      .expect(422);
    expect(r2.body.code).toBe('OPERATING_MODE_CUSTODIAL');
  });
});

// ====================================================================== PAY-12

describe('PAY-12 tracking mode attestation', () => {
  let txnSeq = Date.now() % 1_000_000_000;
  async function record(g: ActiveGroup, payerIdx: number) {
    const payer = g.members[payerIdx]!;
    const ob = await obligationOf(t, g.roundId, payer);
    const res = await t.http
      .post(api(`/contributions/${ob.id}/off-platform`))
      .set(bearer(payer.accessToken))
      .set(idem())
      .send({
        method: 'MOBILE_MONEY_P2P',
        paidAt: new Date().toISOString(),
        // A transaction ID counts once across the platform, so each record has its own.
        externalReference: `TB${++txnSeq}`,
      });
    return { ob, res };
  }

  it('the recipient confirms: obligation SETTLED, TRACKING journal, MUTUAL_ATTESTATION receipt', async () => {
    const g = await activeGroup(t);
    const round = await t.prisma.round.findUniqueOrThrow({
      where: { id: g.roundId },
      include: { recipient: true },
    });
    const recipient = g.members.find((m) => m.userId === round.recipient!.userId)!;
    const payerIdx = g.members.findIndex((m) => m.userId !== recipient.userId);
    const { ob, res } = await record(g, payerIdx);
    expectStatus(res, 201);
    expect(res.body).toMatchObject({ status: 'PENDING_ATTESTATION', awaiting: ['RECIPIENT'] });
    expect((await obligationOf(t, g.roundId, g.members[payerIdx]!)).status).toBe('PROCESSING');

    // A second record while one is pending is refused.
    const again = await record(g, payerIdx);
    expect(again.res.status).toBe(409);
    expect(again.res.body.code).toBe('SETTLEMENT_ALREADY_PENDING');

    const pending = await t.http
      .get(api('/contribution-records/pending-attestation'))
      .set(bearer(recipient.accessToken))
      .expect(200);
    expect(pending.body.map((p: { id: string }) => p.id)).toContain(res.body.id);

    // The payer cannot confirm their own record.
    const self = await t.http
      .post(api(`/contribution-records/${res.body.id}/attest`))
      .set(bearer(g.members[payerIdx]!.accessToken))
      .set(idem())
      .send({ decision: 'CONFIRM' });
    expect(self.status).toBe(403);

    const ok = await t.http
      .post(api(`/contribution-records/${res.body.id}/attest`))
      .set(bearer(recipient.accessToken))
      .set(idem())
      .send({ decision: 'CONFIRM' })
      .expect(200);
    expect(ok.body.status).toBe('CONFIRMED');
    expect((await obligationOf(t, g.roundId, g.members[payerIdx]!)).status).toBe('SETTLED');
    expect((await ledger().balance(Accounts.trackingPool(g.id))).santim).toBe(100_000n);
    const receipt = await t.http
      .get(api(`/contributions/${ob.id}/receipt`))
      .set(bearer(g.members[payerIdx]!.accessToken))
      .expect(200);
    expect(receipt.body).toMatchObject({ evidenceClass: 'MUTUAL_ATTESTATION', method: 'MOBILE_MONEY_P2P' });

    const closed = await t.http
      .post(api(`/contribution-records/${res.body.id}/attest`))
      .set(bearer(recipient.accessToken))
      .set(idem())
      .send({ decision: 'DENY' });
    expect(closed.status).toBe(409);
  });

  it('a denial rejects the record and returns the obligation to DUE with a dispute prompt', async () => {
    const g = await activeGroup(t);
    const round = await t.prisma.round.findUniqueOrThrow({
      where: { id: g.roundId },
      include: { recipient: true },
    });
    const recipient = g.members.find((m) => m.userId === round.recipient!.userId)!;
    const payerIdx = g.members.findIndex((m) => m.userId !== recipient.userId);
    const { res } = await record(g, payerIdx);
    const denied = await t.http
      .post(api(`/contribution-records/${res.body.id}/attest`))
      .set(bearer(recipient.accessToken))
      .set(idem())
      .send({ decision: 'DENY', note: 'Nothing arrived' })
      .expect(200);
    expect(denied.body.status).toBe('REJECTED');
    expect((await obligationOf(t, g.roundId, g.members[payerIdx]!)).status).toBe('DUE');
    const event = await t.prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: res.body.id, eventType: 'contribution.denied' },
    });
    expect((event.payload as { promptDispute: boolean }).promptDispute).toBe(true);
    expect(await t.prisma.ledgerTransaction.count({ where: { sourceId: res.body.id } })).toBe(0);
  });

  it('escalates to the organizer after the window; the organizer never attests their own payment', async () => {
    const g = await activeGroup(t);
    // Round 1 is paid to members[1]; members[2] pays and members[1] does not answer.
    const recipientMembership = await t.prisma.membership.findFirstOrThrow({
      where: { groupId: g.id, userId: g.members[1]!.userId },
    });
    await t.prisma.round.update({
      where: { id: g.roundId },
      data: { recipientMembershipId: recipientMembership.id },
    });
    const { res } = await record(g, 2);
    const attestAsOrganizer = () =>
      t.http
        .post(api(`/contribution-records/${res.body.id}/attest`))
        .set(bearer(g.organizer.accessToken))
        .set(idem())
        .send({ decision: 'CONFIRM' });
    expect((await attestAsOrganizer()).status).toBe(403);

    await t.prisma.contribution.update({
      where: { id: res.body.id },
      data: { createdAt: new Date(Date.now() - 8 * 86_400_000) },
    });
    expect(await t.app.get(ContributionsService).escalateStaleAttestations()).toBeGreaterThanOrEqual(1);
    expect(
      await t.prisma.outboxEvent.count({
        where: { aggregateId: res.body.id, eventType: 'contribution.attestation_escalated' },
      }),
    ).toBe(1);
    const tieBreak = await attestAsOrganizer();
    expect(tieBreak.status).toBe(200);
    const attestation = await t.prisma.contributionAttestation.findFirstOrThrow({
      where: { contributionId: res.body.id, attesterUserId: g.organizer.userId },
    });
    expect(attestation.role).toBe('ORGANIZER');

    // The organizer's own record: the organizer cannot confirm it.
    const own = await record(g, 0);
    expectStatus(own.res, 201);
    const selfAttest = await t.http
      .post(api(`/contribution-records/${own.res.body.id}/attest`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ decision: 'CONFIRM' });
    expect(selfAttest.status).toBe(403);
    expect(selfAttest.body.code).toBe('ATTESTATION_NOT_ALLOWED');
  });

  it('collection completes when every obligation of the round is attested', async () => {
    const g = await activeGroup(t);
    const round = await t.prisma.round.findUniqueOrThrow({
      where: { id: g.roundId },
      include: { recipient: true },
    });
    const recipient = g.members.find((m) => m.userId === round.recipient!.userId)!;
    for (let i = 0; i < g.members.length; i++) {
      const { res } = await record(g, i);
      expectStatus(res, 201);
      // The receiver's own share never leaves them: it is confirmed at once, nobody is asked.
      if (g.members[i]!.userId === recipient.userId) {
        expect(res.body.status).toBe('CONFIRMED');
        continue;
      }
      const attester = recipient;
      const pending = await t.http
        .get(api('/contribution-records/pending-attestation'))
        .set(bearer(attester.accessToken))
        .expect(200);
      expect(pending.body.map((p: { id: string }) => p.id)).toContain(res.body.id);
      await t.http
        .post(api(`/contribution-records/${res.body.id}/attest`))
        .set(bearer(attester.accessToken))
        .set(idem())
        .send({ decision: 'CONFIRM' })
        .expect(200);
    }
    // Collected; members paid the recipient directly, so the worker may already have closed it.
    expect(['COLLECTION_COMPLETE', 'COMPLETED']).toContain(
      (await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } })).status,
    );
    const view = await t.http
      .get(api(`/ekubs/${g.id}/contributions?roundNumber=1`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(view.body.data.every((l: { status: string }) => l.status === 'SETTLED')).toBe(true);
    await t.http
      .get(api(`/ekubs/${g.id}/contributions`))
      .set(bearer(g.members[1]!.accessToken))
      .expect(403);
  });
});

// ====================================================================== SEC-05

describe('SEC-05 webhook forgery', () => {
  it('rejects bad signatures and stale timestamps, dedupes replays, 404s unknown providers', async () => {
    const g = await custodialGroup('1000.05');
    const payer = g.members[1]!;
    const { ob } = await startPayment(t, g, payer);
    const payment = await paymentByObligation(ob.id);
    const [genuine] = await sandbox(t).webhooksFor(payment.reference, { claimedStatus: 'SUCCEEDED' });
    const post = (body: string, headers: Record<string, string>, provider = 'SANDBOX') =>
      t.http
        .post(api(`/payments/webhooks/${provider}`))
        .set(headers)
        .set('Content-Type', 'application/json')
        .send(body);

    const forgeriesBefore = await t.prisma.riskEvent.count({ where: { type: 'WEBHOOK_FORGERY' } });
    const tampered = genuine!.body.replace('"SUCCEEDED"', '"FAILED"');
    const bad = await post(tampered, genuine!.headers);
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');

    const stale = sandbox(t).sign(JSON.parse(genuine!.body), Math.floor(Date.now() / 1000) - 3_600);
    expect((await post(stale.body, stale.headers)).status).toBe(401);
    expect(await t.prisma.riskEvent.count({ where: { type: 'WEBHOOK_FORGERY' } })).toBe(forgeriesBefore + 2);
    expect(await t.prisma.paymentWebhook.count({ where: { paymentTransactionId: payment.id } })).toBe(0);

    expect((await post(genuine!.body, genuine!.headers)).status).toBe(200);
    expect((await post(genuine!.body, genuine!.headers)).status).toBe(200);
    const stored = await t.prisma.paymentWebhook.findMany({ where: { paymentTransactionId: payment.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0]!.attempts).toBe(2);
    expect(Buffer.from(stored[0]!.rawBodyEnc).toString('utf8')).not.toContain(payment.reference);

    expect((await post(genuine!.body, genuine!.headers, 'NOPE')).status).toBe(404);
    expect((await post(genuine!.body, genuine!.headers, 'bad path')).status).toBe(404);

    // Processing asks the provider, which still says pending: nothing changes.
    await deliverWebhooks(t, payment.reference, { process: true, claimedStatus: 'SUCCEEDED' });
    expect((await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'PENDING_PROVIDER',
    );
  });
});
