/**
 * Phase 5 disputes and risk (docs/05 §11, docs/10 §6, docs/13 DSP): parties, duplicates and limits,
 * the staff workflow, payout blocks and holds, refunds through a dispute, SLA escalation, and the
 * organizer dispute-cluster risk rule.
 */
import { DisputesService } from '../../src/modules/disputes/application/disputes.service';
import { PayoutEligibility } from '../../src/modules/payouts/application/eligibility.service';
import { RiskService } from '../../src/modules/risk/application/risk.service';
import { expectStatus, idem, verifiedUser } from '../helpers/ekub';
import {
  activeGroup,
  ActiveGroup,
  api,
  CUSTODY_ENV,
  deliverWebhooks,
  startPayment,
} from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  registerUser,
  RegisteredUser,
  resetRateLimits,
  StaffUser,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;
let support: StaffUser;
let compliance: StaffUser;

beforeAll(async () => {
  t = await createTestApp(CUSTODY_ENV);
  support = await createStaff(t, 'SUPPORT_AGENT');
  compliance = await createStaff(t, 'COMPLIANCE_OFFICER');
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const as = (s: StaffUser | RegisteredUser) => bearer(s.accessToken);
const DESCRIPTION = 'The organizer collected my contribution in cash but it is not recorded.';

function open(u: RegisteredUser, body: Record<string, unknown>) {
  return t.http
    .post(api('/disputes'))
    .set(as(u))
    .set(idem())
    .send({ description: DESCRIPTION, ...body });
}

async function blockingChecks(g: ActiveGroup) {
  const r = await t.app.get(PayoutEligibility).evaluate(t.prisma, g.roundId);
  const failed = r.checks.filter((c) => !c.passed).map((c) => c.code);
  return { dispute: failed.includes('NO_BLOCKING_DISPUTE'), risk: failed.includes('NO_BLOCKING_RISK_HOLD') };
}

describe('DSP customer side', () => {
  it('opens against the organizer, notifies both parties and refuses duplicates and outsiders', async () => {
    const g = await activeGroup(t);
    const member = g.members[1]!;
    const res = expectStatus(await open(member, { category: 'PAYMENT_NOT_RECORDED', groupId: g.id }), 201);
    expect(res.body).toMatchObject({ status: 'OPEN', role: 'RAISER', groupId: g.id });
    expect(res.body.referenceCode).toMatch(/^DSP-[A-Z0-9]{8}$/);
    const row = await t.prisma.dispute.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.respondentId).toBe(g.organizer.userId);

    const theirs = await t.http.get(api('/disputes')).set(as(g.organizer)).expect(200);
    expect(theirs.body.data.find((d: { id: string }) => d.id === res.body.id)).toMatchObject({
      role: 'RESPONDENT',
    });
    await waitFor(() =>
      t.prisma.notification.findFirst({
        where: { userId: g.organizer.userId, templateKey: 'DISPUTE_RAISED_AGAINST', channel: 'IN_APP' },
      }),
    );
    await waitFor(() =>
      t.prisma.notification.findFirst({ where: { userId: member.userId, templateKey: 'DISPUTE_OPENED' } }),
    );

    const dup = await open(member, { category: 'INCORRECT_AMOUNT', groupId: g.id });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_OPEN_DISPUTE');
    const outsider = await verifiedUser(t);
    const denied = await open(outsider, { category: 'ORGANIZER_MISCONDUCT', groupId: g.id });
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('DISPUTE_NOT_PARTY');
    await t.http
      .get(api(`/disputes/${res.body.id}`))
      .set(as(outsider))
      .expect(404);

    const needsTarget = await open(member, { category: 'PAYOUT_NOT_RECEIVED' });
    expect(needsTarget.status).toBe(400);
    expect(needsTarget.body.code).toBe('VALIDATION_FAILED');

    // Both parties talk on the dispute; the respondent cannot withdraw it.
    await t.http
      .post(api(`/disputes/${res.body.id}/messages`))
      .set(as(g.organizer))
      .send({ body: 'I have the receipt and will upload it.' })
      .expect(201);
    const seen = await t.http
      .get(api(`/disputes/${res.body.id}`))
      .set(as(member))
      .expect(200);
    expect(seen.body.messages).toEqual([
      expect.objectContaining({ mine: false, body: 'I have the receipt and will upload it.' }),
    ]);
    await t.http
      .post(api(`/disputes/${res.body.id}/withdraw`))
      .set(as(g.organizer))
      .expect(404);
    const withdrawn = await t.http
      .post(api(`/disputes/${res.body.id}/withdraw`))
      .set(as(member))
      .expect(200);
    expect(withdrawn.body).toMatchObject({ status: 'CLOSED', resolutionCode: 'WITHDRAWN' });
  });

  it('caps the number of open disputes per customer', async () => {
    const u = await registerUser(t);
    for (let i = 0; i < 5; i++) expectStatus(await open(u, { category: 'OTHER' }), 201);
    const sixth = await open(u, { category: 'OTHER' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe('DISPUTE_LIMIT_REACHED');
  });
});

describe('DSP staff workflow', () => {
  it('assigns, asks for information, blocks the payout and resolves with an audit trail', async () => {
    const g = await activeGroup(t);
    const member = g.members[1]!;
    const d = expectStatus(await open(member, { category: 'ORGANIZER_MISCONDUCT', groupId: g.id }), 201).body;

    await t.http.get(api('/admin/disputes?status=OPEN')).set(as(support)).expect(200);
    const assigned = await t.http
      .post(api(`/admin/disputes/${d.id}/assign`))
      .set(as(support))
      .send({})
      .expect(200);
    expect(assigned.body).toMatchObject({ status: 'ASSIGNED', assigneeId: support.userId });

    await t.http
      .post(api(`/admin/disputes/${d.id}/notes`))
      .set(as(support))
      .send({ body: 'Organizer has two prior complaints.', visibility: 'INTERNAL' })
      .expect(201);
    await t.http
      .post(api(`/admin/disputes/${d.id}/notes`))
      .set(as(support))
      .send({ body: 'Please upload the cash receipt.', visibility: 'PARTICIPANTS', requestInfo: true })
      .expect(201);
    const customer = await t.http
      .get(api(`/disputes/${d.id}`))
      .set(as(member))
      .expect(200);
    expect(customer.body.status).toBe('AWAITING_INFO');
    expect(customer.body.messages.map((m: { body: string }) => m.body)).toEqual([
      'Please upload the cash receipt.',
    ]);
    await t.http
      .post(api(`/disputes/${d.id}/messages`))
      .set(as(member))
      .send({ body: 'I paid in cash on Monday; no receipt was given.' })
      .expect(201);
    expect((await t.http.get(api(`/admin/disputes/${d.id}`)).set(as(support))).body.status).toBe(
      'UNDER_REVIEW',
    );

    // Blocking a payout needs compliance; while blocked the round is not eligible.
    await t.http
      .post(api(`/admin/disputes/${d.id}/block-payout`))
      .set(as(support))
      .send({ blocked: true, reason: 'Pending investigation' })
      .expect(403);
    const blocked = await t.http
      .post(api(`/admin/disputes/${d.id}/block-payout`))
      .set(as(compliance))
      .send({ blocked: true, reason: 'Pending investigation' })
      .expect(200);
    expect(blocked.body.blocksPayout).toBe(true);
    expect((await blockingChecks(g)).dispute).toBe(true);

    const resolved = await t.http
      .post(api(`/admin/disputes/${d.id}/resolve`))
      .set(as(support))
      .set(idem())
      .send({
        outcome: 'REJECTED',
        resolutionCode: 'NO_EVIDENCE',
        summary: 'No evidence of a missing contribution was found.',
      })
      .expect(200);
    expect(resolved.body).toMatchObject({ status: 'REJECTED', blocksPayout: false });
    expect((await blockingChecks(g)).dispute).toBe(false);
    const seen = await t.http
      .get(api(`/disputes/${d.id}`))
      .set(as(member))
      .expect(200);
    expect(seen.body).toMatchObject({ status: 'REJECTED', resolutionCode: 'NO_EVIDENCE' });
    expect(seen.body.messages.map((m: { body: string }) => m.body)).not.toContain(
      'Organizer has two prior complaints.',
    );
    const again = await t.http
      .post(api(`/admin/disputes/${d.id}/resolve`))
      .set(as(support))
      .set(idem())
      .send({ outcome: 'RESOLVED', resolutionCode: 'AGAIN', summary: 'Trying to resolve a closed dispute.' });
    expect(again.status).toBe(409);
    expect(
      await t.prisma.auditLog.count({
        where: {
          resourceId: d.id,
          action: { in: ['dispute.assigned', 'dispute.payout_blocked', 'dispute.resolved'] },
        },
      }),
    ).toBe(3);
  });

  it('refunds a custodial contribution through an upheld dispute (second approver required)', async () => {
    const g = await activeGroup(t, { custodial: true });
    const member = g.members[1]!;
    const { ob, res } = await startPayment(t, g, member);
    expectStatus(res, 202);
    const payment = await t.prisma.paymentTransaction.findFirstOrThrow({ where: { obligationId: ob.id } });
    await deliverWebhooks(t, payment.reference);
    const d = expectStatus(
      await open(member, { category: 'INCORRECT_AMOUNT', paymentId: payment.id }),
      201,
    ).body;
    const resolved = await t.http
      .post(api(`/admin/disputes/${d.id}/resolve`))
      .set(as(support))
      .set(idem())
      .send({
        outcome: 'RESOLVED',
        resolutionCode: 'PARTIAL_REFUND',
        summary: 'Part of the contribution is refunded to the member.',
        refund: { amount: '100.00', reasonCode: 'DISPUTE_UPHELD' },
      })
      .expect(200);
    expect(resolved.body.refunds).toEqual([
      expect.objectContaining({ status: 'REQUESTED', amount: { amount: '100.00', currency: 'ETB' } }),
    ]);
    const refund = await t.prisma.refundRequest.findFirstOrThrow({ where: { disputeId: d.id } });
    expect(refund.originalPaymentId).toBe(payment.id);
  });

  it('escalates disputes past their SLA and alerts on-call', async () => {
    const u = await registerUser(t);
    const d = expectStatus(await open(u, { category: 'OTHER' }), 201).body;
    await t.prisma.dispute.update({ where: { id: d.id }, data: { slaDueAt: new Date(Date.now() - 60_000) } });
    await t.app.get(DisputesService).escalateOverdue();
    const row = await t.prisma.dispute.findUniqueOrThrow({ where: { id: d.id } });
    expect(row).toMatchObject({ status: 'ESCALATED', escalationLevel: 1 });
    expect(row.slaDueAt.getTime()).toBeGreaterThan(Date.now());
    await t.prisma.operationalAlert.findFirstOrThrow({ where: { kind: 'DISPUTE_SLA_BREACH' } });
  });
});

describe('RISK rules and holds', () => {
  it('holds a group whose organizer faces a cluster of disputes until compliance releases it', async () => {
    const g = await activeGroup(t, { rules: { maxMembers: 4 } });
    for (const m of g.members.slice(1)) {
      expectStatus(await open(m, { category: 'ORGANIZER_MISCONDUCT', groupId: g.id }), 201);
    }
    await t.app.get(RiskService).evaluateRules();
    await t.app.get(RiskService).evaluateRules(); // idempotent while live
    const events = await t.http
      .get(api(`/admin/risk-events?groupId=${g.id}&type=ORGANIZER_DISPUTE_CLUSTER`))
      .set(as(compliance))
      .expect(200);
    expect(events.body.data).toHaveLength(1);
    expect(events.body.data[0]).toMatchObject({
      isBlocking: true,
      holdActive: true,
      subjectUserId: g.organizer.userId,
    });
    expect((await blockingChecks(g)).risk).toBe(true);

    await t.http
      .patch(api(`/admin/risk-events/${events.body.data[0].id}`))
      .set(as(support))
      .send({ status: 'DISMISSED', note: 'Not allowed' })
      .expect(403);
    const released = await t.http
      .patch(api(`/admin/risk-events/${events.body.data[0].id}`))
      .set(as(compliance))
      .send({ status: 'DISMISSED', note: 'Complaints are about one cash round, handled in disputes.' })
      .expect(200);
    expect(released.body).toMatchObject({ status: 'DISMISSED', holdActive: false });
    expect((await blockingChecks(g)).risk).toBe(false);
  });

  it('places and releases a manual hold on a user', async () => {
    const u = await registerUser(t);
    const hold = await t.http
      .post(api('/admin/risk-events'))
      .set(as(compliance))
      .send({ subjectUserId: u.userId, severity: 'HIGH', reason: 'Identity documents under review' })
      .expect(201);
    expect(hold.body).toMatchObject({ type: 'MANUAL_HOLD', holdActive: true });
    const none = await t.http
      .post(api('/admin/risk-events'))
      .set(as(compliance))
      .send({ severity: 'HIGH', reason: 'No subject given' })
      .expect(400);
    expect(none.body.code).toBe('VALIDATION_FAILED');
    await t.http
      .patch(api(`/admin/risk-events/${hold.body.id}`))
      .set(as(compliance))
      .send({ status: 'ACTIONED', note: 'Documents verified' })
      .expect(200);
    const twice = await t.http
      .patch(api(`/admin/risk-events/${hold.body.id}`))
      .set(as(compliance))
      .send({ status: 'DISMISSED', note: 'Already closed' })
      .expect(409);
    expect(twice.body.code).toBe('RISK_EVENT_STATE_INVALID');
    expect(
      await t.prisma.auditLog.count({ where: { resourceId: hold.body.id, action: { startsWith: 'risk.' } } }),
    ).toBe(2);
  });
});
