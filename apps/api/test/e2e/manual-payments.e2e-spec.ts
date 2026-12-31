import { randomUUID } from 'node:crypto';
import { RoundsService } from '../../src/modules/ekub/application/rounds.service';
import {
  accept,
  codeInvite,
  confirm,
  createGroup,
  expectStatus,
  idem,
  rulesInput,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import { activePayoutAccount, api, CUSTODY_ENV, obligationOf } from '../helpers/finance';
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

beforeAll(async () => {
  // Company-managed Ekubs hold members' money: offered only where custody is licensed.
  t = await createTestApp(CUSTODY_ENV);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

interface Running {
  id: string;
  organizer: RegisteredUser;
  members: RegisteredUser[];
  roundId: string;
}

/** An ACTIVE 3-member Ekub with round 1 collecting; `rules` decide who manages the money. */
async function running(organizer: RegisteredUser, rules: Record<string, unknown>): Promise<Running> {
  const g = await createGroup(t, organizer, { rules: { maxMembers: 3, ...rules } });
  await submit(t, g);
  expectStatus(await confirm(t, organizer, g.id, g.hash), 200);
  const code = await codeInvite(t, g);
  const members = [organizer];
  for (let i = 1; i < 3; i++) {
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
  return { id: g.id, organizer, members, roundId: round.id };
}

function pay(u: RegisteredUser, obligationId: string, body: Record<string, unknown>) {
  return t.http
    .post(api(`/contributions/${obligationId}/off-platform`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ paidAt: new Date().toISOString(), ...body });
}

/** A clean screenshot owned by `u` (the upload pipeline itself is covered by the files tests). */
async function screenshot(u: RegisteredUser, sha256 = randomUUID().replace(/-/g, '').padEnd(64, '0')) {
  const f = await t.prisma.fileObject.create({
    data: {
      ownerId: u.userId,
      purpose: 'ATTESTATION_EVIDENCE',
      bucket: 'private',
      objectKey: `test/${randomUUID()}`,
      contentType: 'image/png',
      sizeBytes: 100,
      sha256,
      scanStatus: 'CLEAN',
    },
  });
  return f;
}

let txnSeq = Date.now() % 1_000_000_000;
const txn = () => `TB${++txnSeq}`;

describe('organizer-managed Ekub (members transfer to the organizer)', () => {
  let g: Running;
  let accountId: string;

  beforeAll(async () => {
    // Runs before the file's beforeEach: start from a clean sign-up allowance.
    await resetRateLimits(t);
    const organizer = await verifiedUser(t);
    accountId = await activePayoutAccount(t, organizer);
    g = await running(organizer, {
      contributionCollector: 'ORGANIZER',
      payTo: { payoutAccountId: accountId },
    });
  });

  it('needs a receiving account, and only the organizer’s own active one', async () => {
    const organizer = await verifiedUser(t);
    const none = await t.http
      .post(api('/ekubs'))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({
        name: 'No account Ekub',
        visibility: 'PRIVATE',
        operatingMode: 'TRACKING',
        rules: rulesInput({ contributionCollector: 'ORGANIZER' }),
      });
    expect(none.status).toBe(400);
    expect(none.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'rules.payTo' })]),
    );
    const someoneElses = await t.http
      .post(api('/ekubs'))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({
        name: 'Borrowed account Ekub',
        visibility: 'PRIVATE',
        operatingMode: 'TRACKING',
        rules: rulesInput({
          contributionCollector: 'ORGANIZER',
          payTo: { payoutAccountId: accountId },
        }),
      });
    expect(someoneElses.status).toBe(400);
    expect(someoneElses.body.errors[0]).toMatchObject({
      field: 'rules.payTo.payoutAccountId',
      code: 'NOT_FOUND',
    });
  });

  it('the rules show the account masked; a member who owes sees the full number to transfer to', async () => {
    const view = await t.http
      .get(api(`/ekubs/${g.id}`))
      .set(bearer(g.members[1]!.accessToken))
      .expect(200);
    expect(view.body.rules.payTo).toMatchObject({ providerCode: 'TELEBIRR', accountName: 'Abebe Kebede' });
    expect(view.body.rules.payTo.accountMasked).toMatch(/\*{4}/);
    const ob = await obligationOf(t, g.roundId, g.members[1]!);
    const mine = await t.http
      .get(api(`/contributions/${ob.id}`))
      .set(bearer(g.members[1]!.accessToken))
      .expect(200);
    expect(mine.body.collector).toBe('ORGANIZER');
    // When paying opened: the round's start, so a "coming up" payment can say from when.
    const round = await t.prisma.round.findUniqueOrThrow({ where: { id: g.roundId } });
    expect(new Date(mine.body.opensAt).toISOString()).toBe(round.startsAt.toISOString());
    expect(mine.body.receivingAccounts).toEqual([
      expect.objectContaining({
        owner: 'ORGANIZER',
        providerCode: 'TELEBIRR',
        accountNumber: expect.stringMatching(/^\+2519\d{8}$/),
      }),
    ]);
  });

  it('checks the amount and asks for proof', async () => {
    const m = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, m);
    const wrong = await pay(m, ob.id, {
      providerCode: 'TELEBIRR',
      amount: '999.00',
      externalReference: txn(),
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body).toMatchObject({ code: 'AMOUNT_MISMATCH', expected: { amount: '1000.00' } });
    const noAmount = await pay(m, ob.id, { providerCode: 'TELEBIRR', externalReference: txn() });
    expect(noAmount.status).toBe(400);
    expect(noAmount.body.errors[0]).toMatchObject({ field: 'amount', code: 'REQUIRED' });
    const noProof = await pay(m, ob.id, { providerCode: 'TELEBIRR', amount: '1000.00' });
    expect(noProof.status).toBe(422);
    expect(noProof.body.code).toBe('PROOF_REQUIRED');
  });

  it('rejects a reused transaction ID however it is typed; a rejection needs a reason the payer sees', async () => {
    const [organizer, a, b] = [g.organizer, g.members[1]!, g.members[2]!];
    const ref = txn();
    const obA = await obligationOf(t, g.roundId, a);
    const first = expectStatus(
      await pay(a, obA.id, { providerCode: 'TELEBIRR', amount: '1000.00', externalReference: ref }),
      201,
    );
    expect(first.body).toMatchObject({
      status: 'PENDING_ATTESTATION',
      awaiting: ['ORGANIZER'],
      providerCode: 'TELEBIRR',
    });

    // Everyone in the Ekub sees the payment as "checking" until the organizer decides.
    const round = await t.http
      .get(api(`/rounds/${g.roundId}`))
      .set(bearer(b.accessToken))
      .expect(200);
    expect(
      round.body.obligations.find((o: { membershipId: string }) => o.membershipId === obA.membershipId),
    ).toMatchObject({
      state: 'CHECKING',
    });
    expect(round.body.states).toMatchObject({ checking: 1, late: 0 });

    const obB = await obligationOf(t, g.roundId, b);
    const spaced = `${ref.slice(0, 3)} ${ref.slice(3).toLowerCase()}`;
    const reused = await pay(b, obB.id, {
      providerCode: 'TELEBIRR',
      amount: '1000.00',
      externalReference: spaced,
    });
    expect(reused.status).toBe(409);
    expect(reused.body.code).toBe('TRANSACTION_ID_ALREADY_USED');

    const pending = await t.http
      .get(api('/contribution-records/pending-attestation'))
      .set(bearer(organizer.accessToken))
      .expect(200);
    expect(pending.body.find((p: { id: string }) => p.id === first.body.id)).toMatchObject({
      providerCode: 'TELEBIRR',
      riskFlags: [],
      attestAs: 'ORGANIZER',
    });

    const noReason = await t.http
      .post(api(`/contribution-records/${first.body.id}/attest`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ decision: 'DENY' });
    expect(noReason.status).toBe(422);
    expect(noReason.body.code).toBe('REJECTION_REASON_REQUIRED');

    const denied = await t.http
      .post(api(`/contribution-records/${first.body.id}/attest`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ decision: 'DENY', reason: 'No money arrived on my Telebirr' })
      .expect(200);
    expect(denied.body).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'No money arrived on my Telebirr',
    });
    const seen = await t.http
      .get(api(`/contributions/${obA.id}`))
      .set(bearer(a.accessToken))
      .expect(200);
    expect(seen.body.status).toBe('DUE');
    const after = await t.http
      .get(api(`/rounds/${g.roundId}`))
      .set(bearer(b.accessToken))
      .expect(200);
    expect(
      after.body.obligations.find((o: { membershipId: string }) => o.membershipId === obA.membershipId),
    ).toMatchObject({
      state: 'DUE',
    });
    expect(seen.body.settlement).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'No money arrived on my Telebirr',
    });
    const event = await t.prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: first.body.id, eventType: 'contribution.denied' },
    });
    expect(event.payload).toMatchObject({ reason: 'No money arrived on my Telebirr' });
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { resourceId: first.body.id, action: 'contribution.denied' },
    });
    expect(audit.reason).toBe('No money arrived on my Telebirr');

    // A rejected ID is free again, but the next approver is warned.
    const retry = expectStatus(
      await pay(b, obB.id, { providerCode: 'TELEBIRR', amount: '1000.00', externalReference: ref }),
      201,
    );
    const row = await t.prisma.contribution.findUniqueOrThrow({ where: { id: retry.body.id } });
    expect(row.riskFlags).toContain('REFERENCE_REJECTED_BEFORE');
    expect(
      await t.prisma.riskEvent.count({
        where: { type: 'SUSPICIOUS_MANUAL_PAYMENT', subjectUserId: b.userId },
      }),
    ).toBe(1);
  });

  it('rejects a reused screenshot and lets only the payer and the approver open it', async () => {
    const organizer = await verifiedUser(t);
    const acc = await activePayoutAccount(t, organizer);
    const h = await running(organizer, {
      contributionCollector: 'ORGANIZER',
      payTo: { payoutAccountId: acc },
    });
    const [a, b] = [h.members[1]!, h.members[2]!];
    const shared = 'ab'.repeat(32);
    const fa = await screenshot(a, shared);
    const ok = expectStatus(
      await pay(a, (await obligationOf(t, h.roundId, a)).id, {
        providerCode: 'TELEBIRR',
        amount: '1000.00',
        evidenceFileId: fa.id,
      }),
      201,
    );
    const fb = await screenshot(b, shared);
    const copy = await pay(b, (await obligationOf(t, h.roundId, b)).id, {
      providerCode: 'TELEBIRR',
      amount: '1000.00',
      evidenceFileId: fb.id,
    });
    expect(copy.status).toBe(409);
    expect(copy.body.code).toBe('SCREENSHOT_ALREADY_USED');
    // Proof by screenshot alone is accepted but flagged, and the payer shows up for review.
    const row = await t.prisma.contribution.findUniqueOrThrow({ where: { id: ok.body.id } });
    expect(row.riskFlags).toContain('SCREENSHOT_WITHOUT_TRANSACTION_ID');
    expect(
      await t.prisma.riskEvent.count({
        where: { subjectUserId: a.userId, type: 'SUSPICIOUS_MANUAL_PAYMENT' },
      }),
    ).toBeGreaterThan(0);

    // Another member may not open someone else's screenshot.
    const peek = await t.http
      .get(api(`/contribution-records/${ok.body.id}/evidence-url`))
      .set(bearer(b.accessToken));
    expect(peek.status).toBe(404);
  });
});

describe('company-managed Ekub (members transfer to a company account; staff approve)', () => {
  let admin: StaffUser;
  let approver: StaffUser;
  let operator: StaffUser;

  beforeAll(async () => {
    // Runs before the file's beforeEach: start from a clean sign-up allowance.
    await resetRateLimits(t);
    admin = await createStaff(t, 'SUPER_ADMIN');
    approver = await createStaff(t, 'FINANCE_APPROVER');
    operator = await createStaff(t, 'FINANCE_OPERATOR');
  });

  it('a company account is used only after a second admin approves it; numbers are stored encrypted', async () => {
    const before = await t.prisma.companyAccount.count({ where: { status: 'ACTIVE' } });
    const number = `09${String(Date.now()).slice(-8)}`;
    const created = await t.http
      .post(api('/admin/company-accounts'))
      .set(bearer(admin.accessToken))
      .set(idem())
      .send({
        providerCode: 'TELEBIRR',
        accountNumber: number,
        accountHolderName: 'Digital Ekub PLC',
        reason: 'Main Telebirr collection account',
      });
    expectStatus(created, 201);
    expect(created.body).toMatchObject({
      status: 'PENDING_APPROVAL',
      accountMasked: expect.stringMatching(/\*{4}/),
    });
    const row = await t.prisma.companyAccount.findUniqueOrThrow({ where: { id: created.body.id } });
    const stored = Buffer.from(row.accountIdentifierEnc).toString('latin1');
    expect(stored).not.toContain(number.slice(1));
    expect(stored).not.toContain(`+251${number.slice(1)}`);
    expect(await t.prisma.companyAccount.count({ where: { status: 'ACTIVE' } })).toBe(before);

    // The maker cannot approve their own request.
    const self = await t.http
      .post(api(`/admin/approval-requests/${created.body.approvalRequestId}/decide`))
      .set(bearer(admin.accessToken))
      .set(idem())
      .send({ decision: 'APPROVE' });
    expect(self.status).toBe(403);
    expect(self.body.code).toBe('MAKER_CHECKER_VIOLATION');
    expectStatus(
      await t.http
        .post(api(`/admin/approval-requests/${created.body.approvalRequestId}/decide`))
        .set(bearer(approver.accessToken))
        .set(idem())
        .send({ decision: 'APPROVE', note: 'Checked with the bank letter' }),
      200,
    );
    const active = await t.prisma.companyAccount.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(active.status).toBe('ACTIVE');
  });

  it('members cannot confirm company payments; staff see the payer’s KYC and trust and decide with a reason', async () => {
    const organizer = await verifiedUser(t);
    const g = await running(organizer, { contributionCollector: 'COMPANY' });
    const [a, b] = [g.members[1]!, g.members[2]!];
    const obA = await obligationOf(t, g.roundId, a);

    const cash = await pay(a, obA.id, { method: 'CASH', amount: '1000.00' });
    expect(cash.status).toBe(400);
    expect(cash.body.errors[0]).toMatchObject({ field: 'providerCode', code: 'REQUIRED' });

    const mine = await t.http
      .get(api(`/contributions/${obA.id}`))
      .set(bearer(a.accessToken))
      .expect(200);
    expect(mine.body.receivingAccounts.length).toBeGreaterThan(0);
    expect(mine.body.receivingAccounts.every((x: { owner: string }) => x.owner === 'COMPANY')).toBe(true);

    const rec = expectStatus(
      await pay(a, obA.id, { providerCode: 'TELEBIRR', amount: '1000.00', externalReference: txn() }),
      201,
    );
    expect(rec.body.awaiting).toEqual(['PLATFORM']);
    for (const u of [organizer, b]) {
      const tryIt = await t.http
        .post(api(`/contribution-records/${rec.body.id}/attest`))
        .set(bearer(u.accessToken))
        .set(idem())
        .send({ decision: 'CONFIRM' });
      expect(tryIt.status).toBe(403);
    }

    const queue = await t.http.get(api('/admin/deposits')).set(bearer(operator.accessToken)).expect(200);
    const item = queue.body.data.find((d: { id: string }) => d.id === rec.body.id);
    expect(item).toMatchObject({
      group: { id: g.id },
      amount: { amount: '1000.00' },
      expected: { amount: '1000.00' },
      payer: { kycLevel: 'L1_BASIC', trust: { level: 'NEW', trustedPayer: false } },
    });
    expect(item.payer.phoneMasked).toMatch(/\*{4}/);

    const noReason = await t.http
      .post(api(`/admin/deposits/${rec.body.id}/decision`))
      .set(bearer(operator.accessToken))
      .set(idem())
      .send({ decision: 'REJECT' });
    expect(noReason.status).toBe(422);
    expect(noReason.body.code).toBe('REJECTION_REASON_REQUIRED');
    const approved = await t.http
      .post(api(`/admin/deposits/${rec.body.id}/decision`))
      .set(bearer(operator.accessToken))
      .set(idem())
      .send({ decision: 'APPROVE' })
      .expect(200);
    expect(approved.body.status).toBe('CONFIRMED');
    expect((await obligationOf(t, g.roundId, a)).status).toBe('SETTLED');
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { resourceId: rec.body.id, action: 'contribution.attested' },
    });
    expect(audit).toMatchObject({ actorType: 'STAFF', actorId: operator.userId });

    // Company groups never escalate to the organizer.
    const obB = await obligationOf(t, g.roundId, b);
    const recB = expectStatus(
      await pay(b, obB.id, { providerCode: 'TELEBIRR', amount: '1000.00', externalReference: txn() }),
      201,
    );
    await t.prisma.contribution.update({
      where: { id: recB.body.id },
      data: { createdAt: new Date(Date.now() - 30 * 86_400_000) },
    });
    const { ContributionsService } =
      await import('../../src/modules/contributions/application/contributions.service');
    await t.app.get(ContributionsService).escalateStaleAttestations();
    expect(
      await t.prisma.outboxEvent.count({
        where: { aggregateId: recB.body.id, eventType: 'contribution.attestation_escalated' },
      }),
    ).toBe(0);

    const rejected = await t.http
      .post(api(`/admin/deposits/${recB.body.id}/decision`))
      .set(bearer(operator.accessToken))
      .set(idem())
      .send({ decision: 'REJECT', reason: 'Transaction ID not found in the Telebirr statement' })
      .expect(200);
    expect(rejected.body).toMatchObject({
      status: 'REJECTED',
      rejectionReason: expect.stringContaining('statement'),
    });
  });

  it('only staff with the right permission can list or decide deposits', async () => {
    const auditor = await createStaff(t, 'AUDITOR');
    expect((await t.http.get(api('/admin/deposits')).set(bearer(auditor.accessToken))).status).toBe(200);
    const decide = await t.http
      .post(api(`/admin/deposits/${randomUUID()}/decision`))
      .set(bearer(auditor.accessToken))
      .set(idem())
      .send({ decision: 'APPROVE' });
    expect(decide.status).toBe(403);
    const customer = await verifiedUser(t);
    // Customer tokens are not accepted on staff routes at all.
    expect((await t.http.get(api('/admin/deposits')).set(bearer(customer.accessToken))).status).toBe(401);
  });
});
