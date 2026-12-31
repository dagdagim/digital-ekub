/**
 * Proxy members: a relative manages a member's Ekub payments after the member agrees with an SMS
 * code. The proxy can only use routes marked for it; every proxied request records both people.
 */
import { randomUUID } from 'node:crypto';
import { idem, verifiedUser } from '../helpers/ekub';
import { activeGroup, api, obligationOf } from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  otpFromSink,
  RegisteredUser,
  resetRateLimits,
  sinkMessages,
  TestApp,
  uniquePhone,
} from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const ON_BEHALF = 'x-on-behalf-of';

function ask(proxy: RegisteredUser, memberPhone: string) {
  return t.http
    .post(api('/proxies'))
    .set(bearer(proxy.accessToken))
    .set(idem())
    .send({ memberPhone, relationship: 'CHILD' });
}

describe('proxy members', () => {
  it('the member consents by SMS code; the helper acts only where allowed; either side can end it', async () => {
    const g = await activeGroup(t, { rules: { contributionCollector: 'ORGANIZER' } });
    const member = g.members[1]!;
    const helper = await verifiedUser(t);

    const started = Date.now();
    const asked = await ask(helper, member.phone.e164).expect(201);
    expect(asked.body.status).toBe('PENDING_CONSENT');
    const code = await otpFromSink(t, member.phone.e164, started);
    // The member is told who is asking before the code arrives.
    const texts = (await sinkMessages(t, member.phone.e164)).map((m) => m.body);
    expect(texts.some((x) => /asks to manage your Ekub payments|በእርስዎ ስም ለማስተዳደር/.test(x))).toBe(true);

    // Nothing can be done for the member before they agree.
    await t.http
      .get(api('/contributions'))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .expect(403)
      .expect((r) => expect(r.body.code).toBe('PROXY_NOT_ALLOWED'));

    const wrong = code === '000000' ? '111111' : '000000';
    await t.http
      .post(api(`/proxies/${asked.body.id}/confirm`))
      .set(bearer(helper.accessToken))
      .send({ challengeId: asked.body.challengeId, code: wrong })
      .expect((r) => expect(r.body.code).toBe('OTP_INVALID'));
    const active = await t.http
      .post(api(`/proxies/${asked.body.id}/confirm`))
      .set(bearer(helper.accessToken))
      .send({ challengeId: asked.body.challengeId, code })
      .expect(200);
    expect(active.body).toMatchObject({
      status: 'ACTIVE',
      member: { userId: member.userId },
      proxy: { userId: helper.userId },
    });

    // The helper sees the member's Ekub and dues, and reports a payment for them.
    const groups = await t.http
      .get(api('/ekubs'))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .expect(200);
    expect(JSON.stringify(groups.body)).toContain(g.id);
    const ob = await obligationOf(t, g.roundId, member);
    const reported = await t.http
      .post(api(`/contributions/${ob.id}/off-platform`))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .set(idem())
      .send({
        paidAt: new Date().toISOString(),
        providerCode: 'TELEBIRR',
        amount: '1000.00',
        externalReference: `TX${randomUUID().slice(0, 10).toUpperCase()}`,
      })
      .expect(201);
    expect(reported.body.status).toBe('PENDING_ATTESTATION');

    // Payout accounts, ID uploads and anything not marked for proxies are refused.
    await t.http
      .get(api('/users/me/payout-accounts'))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .expect(403);
    await t.http
      .post(api('/files/upload-intents'))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .send({ purpose: 'KYC_DOCUMENT', contentType: 'image/png', sizeBytes: 100, sha256: 'a'.repeat(64) })
      .expect(403);
    // Someone without the relationship cannot use the header.
    const stranger = await verifiedUser(t);
    await t.http
      .get(api('/contributions'))
      .set(bearer(stranger.accessToken))
      .set(ON_BEHALF, member.userId)
      .expect(403);

    // Every proxied request names both people.
    const acted = await t.prisma.auditLog.findMany({
      where: { action: 'proxy.acted', actorId: helper.userId, resourceId: member.userId },
    });
    expect(acted.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(acted.map((a) => a.changes))).toContain('off-platform');

    // Support can find it; the member ends it and it stops at once.
    const support = await createStaff(t, 'SUPPORT_AGENT');
    const staffView = await t.http
      .get(api('/admin/proxies'))
      .query({ userId: member.userId })
      .set(bearer(support.accessToken))
      .expect(200);
    expect(staffView.body.map((r: { id: string }) => r.id)).toContain(asked.body.id);
    // The Helpers page opens with no one named: the newest first.
    const newest = await t.http.get(api('/admin/proxies')).set(bearer(support.accessToken)).expect(200);
    expect(newest.body.map((r: { id: string }) => r.id)).toContain(asked.body.id);
    const mine = await t.http.get(api('/proxies')).set(bearer(member.accessToken)).expect(200);
    expect(mine.body.helpedBy.map((r: { id: string }) => r.id)).toEqual([asked.body.id]);
    await t.http
      .post(api(`/proxies/${asked.body.id}/revoke`))
      .set(bearer(member.accessToken))
      .expect(200)
      .expect((r) => expect(r.body.status).toBe('REVOKED'));
    await t.http
      .get(api('/contributions'))
      .set(bearer(helper.accessToken))
      .set(ON_BEHALF, member.userId)
      .expect(403);
  });

  it('asking for a number without an account looks the same and sends nothing', async () => {
    const helper = await verifiedUser(t);
    const nobody = uniquePhone();
    const res = await ask(helper, nobody.e164).expect(201);
    expect(Object.keys(res.body).sort()).toEqual(
      ['challengeId', 'expiresAt', 'id', 'resendAvailableAt', 'status'].sort(),
    );
    expect(await sinkMessages(t, nobody.e164)).toEqual([]);
    expect(await t.prisma.proxyRelationship.count({ where: { proxyUserId: helper.userId } })).toBe(0);
  });
});
