/**
 * Savings history certificates: a frozen statement of contributions and payouts as a PDF with a
 * QR code, and the public check behind that QR.
 */
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../src/common/security/crypto';
import { MemoryObjectStorage, OBJECT_STORAGE } from '../../src/modules/files/infrastructure/object-storage';
import { idem, verifiedUser } from '../helpers/ekub';
import { activeGroup, api } from '../helpers/finance';
import { bearer, createTestApp, resetRateLimits, TestApp } from '../helpers/test-app';

let t: TestApp;
let storage: MemoryObjectStorage;

beforeAll(async () => {
  t = await createTestApp();
  storage = t.app.get(OBJECT_STORAGE);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

describe('savings certificates', () => {
  it('states what was paid and received, carries a QR check, and can be withdrawn', async () => {
    const g = await activeGroup(t, { rules: { contributionAmount: '500.00' } });
    const member = g.members[1]!;
    // Record a history: one on time, one late, one missed, and a confirmed payout of 1500.
    const obligations = await t.prisma.contributionObligation.findMany({
      where: { groupId: g.id, membership: { userId: member.userId } },
      include: { round: true },
      orderBy: { round: { roundNumber: 'asc' } },
    });
    expect(obligations).toHaveLength(3);
    const states = [
      { status: 'SETTLED', isLate: false },
      { status: 'SETTLED', isLate: true },
      { status: 'DEFAULTED', isLate: true },
    ] as const;
    for (const [i, o] of obligations.entries()) {
      await t.prisma.contributionObligation.update({
        where: { id: o.id },
        data: { status: states[i]!.status, isLate: states[i]!.isLate },
      });
    }
    const membership = await t.prisma.membership.findFirstOrThrow({
      where: { groupId: g.id, userId: member.userId },
    });
    const request = await t.prisma.payoutRequest.create({
      data: {
        groupId: g.id,
        roundId: obligations[0]!.roundId,
        recipientMembershipId: membership.id,
        amount: 150_000n,
        status: 'COMPLETED',
        requestedById: g.organizer.userId,
        eligibilitySnapshot: {},
      },
    });
    await t.prisma.payout.create({
      data: { payoutRequestId: request.id, attemptNumber: 1, status: 'CONFIRMED', amount: 150_000n },
    });

    const issued = await t.http
      .post(api('/users/me/savings-certificates'))
      .set(bearer(member.accessToken))
      .set(idem())
      .expect(201);
    expect(issued.body.number).toMatch(/^DE-[0-9A-HJKMNP-TV-Z]{10}$/);
    expect(issued.body.totals).toEqual({ ekubs: 1, paid: '1000.00', received: '1500.00' });

    const row = await t.prisma.savingsCertificate.findUniqueOrThrow({ where: { id: issued.body.id } });
    expect(createHash('sha256').update(canonicalJson(row.snapshot)).digest('hex')).toBe(row.sha256);
    const file = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: row.fileId! } });
    expect(file).toMatchObject({ purpose: 'CERTIFICATE', contentType: 'application/pdf' });
    const pdf = await storage.read('private', file.objectKey, 5 * 1024 * 1024);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

    // The QR link opens the public check; a wrong tag looks like a missing certificate.
    const url = new URL(issued.body.verifyUrl);
    const tag = url.searchParams.get('t')!;
    expect(url.pathname).toBe(`/verify/${issued.body.number}`);
    const check = await t.http
      .get(api(`/certificates/${issued.body.number}/verify`))
      .query({ t: tag })
      .expect(200);
    expect(check.body).toMatchObject({
      status: 'VALID',
      fingerprint: row.sha256,
      trust: { onTime: 1, late: 1, missed: 1 },
      totals: { paid: '1000.00', received: '1500.00' },
    });
    expect(check.body.ekubs[0]).toMatchObject({ contribution: '500.00', onTime: 1, late: 1, missed: 1 });
    await t.http
      .get(api(`/certificates/${issued.body.number}/verify`))
      .query({ t: tag.replace(/.$/, (c) => (c === '0' ? '1' : '0')) })
      .expect(404);
    await t.http.get(api('/certificates/DE-0000000000/verify')).query({ t: tag }).expect(404);

    // Only the holder can download or withdraw it.
    await t.http
      .get(api(`/users/me/savings-certificates/${row.id}/document-url`))
      .set(bearer(member.accessToken))
      .expect(200);
    const other = g.members[2]!;
    await t.http
      .get(api(`/users/me/savings-certificates/${row.id}/document-url`))
      .set(bearer(other.accessToken))
      .expect(404);
    await t.http
      .post(api(`/users/me/savings-certificates/${row.id}/revoke`))
      .set(bearer(other.accessToken))
      .expect(404);
    await t.http
      .post(api(`/users/me/savings-certificates/${row.id}/revoke`))
      .set(bearer(member.accessToken))
      .expect(200);
    const revoked = await t.http
      .get(api(`/certificates/${issued.body.number}/verify`))
      .query({ t: tag })
      .expect(200);
    expect(revoked.body.status).toBe('REVOKED');

    const actions = await t.prisma.auditLog.findMany({
      where: { resourceId: row.id },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['certificate.issued', 'certificate.downloaded', 'certificate.revoked']),
    );
  });

  it('a member with nothing due yet cannot get one', async () => {
    const u = await verifiedUser(t);
    const res = await t.http
      .post(api('/users/me/savings-certificates'))
      .set(bearer(u.accessToken))
      .set(idem())
      .expect(422);
    expect(res.body.code).toBe('NO_SAVINGS_HISTORY');
  });
});
