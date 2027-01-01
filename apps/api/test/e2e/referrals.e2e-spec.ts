/**
 * Invite sharing and referral rewards: who brought whom, when it counts (the Ekub started), the
 * credit earned, and spending it off the next plan (given back if that invoice is dropped).
 */
import { ReferralsService } from '../../src/modules/ekub/application/referrals.service';
import { DiscoveryService } from '../../src/modules/ekub/application/discovery.service';
import { SubscriptionsService } from '../../src/modules/finance/application/subscriptions.service';
import {
  accept,
  codeInvite,
  confirm,
  createGroup,
  dropPaidPlan,
  expectStatus,
  idem,
  publicOrganizer,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import { api, CUSTODY_ENV } from '../helpers/finance';
import { bearer, createStaff, createTestApp, resetRateLimits, TestApp, waitFor } from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  // Public Ekubs pay the Digital Ekub account, which needs custody on.
  t = await createTestApp(CUSTODY_ENV);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

async function programme(value: unknown) {
  await t.prisma.systemConfig.upsert({
    where: { key: 'rewards.referrals' },
    create: { key: 'rewards.referrals', value: value as object },
    update: { value: value as object },
  });
}

describe('invite sharing and referral rewards', () => {
  it('link invites come with a QR code and a Telegram share link', async () => {
    const org = await verifiedUser(t);
    const g = await createGroup(t, org);
    await submit(t, g);
    const res = await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(org.accessToken))
      .set(idem())
      .send({ channel: 'LINK', maxUses: 5 })
      .expect(201);
    expect(res.body.qrSvg).toMatch(/^<svg[\s\S]*<\/svg>\s*$/);
    expect(res.body.telegramShareUrl).toBe(
      `https://t.me/share/url?url=${encodeURIComponent(res.body.link)}&text=${encodeURIComponent(
        `Join my Ekub "${g.body.name}" on Digital Ekub`,
      )}`,
    );
  });

  it('people who join through a member earn them credit once the Ekub starts; it comes off the next plan', async () => {
    await programme({
      enabled: true,
      qualifiedPerReward: 2,
      rewardAmount: '50.00',
      maxInvoiceShareBps: 5000,
    });
    const org = await verifiedUser(t);
    const g = await createGroup(t, org);
    await submit(t, g);
    expectStatus(await confirm(t, org, g.id, g.hash), 200);
    const code = await codeInvite(t, g);
    for (let i = 0; i < 2; i++) {
      expectStatus(await accept(t, await verifiedUser(t), { code }, g.hash), 201);
    }
    expect(await t.prisma.referral.count({ where: { referrerUserId: org.userId, status: 'JOINED' } })).toBe(
      2,
    );
    // Nothing is earned until the Ekub starts.
    expect(await t.prisma.referralCredit.count({ where: { userId: org.userId } })).toBe(0);

    expectStatus(
      await t.http
        .post(api(`/ekubs/${g.id}/activate`))
        .set(bearer(org.accessToken))
        .set(idem()),
      200,
    );
    const credits = await t.prisma.referralCredit.findMany({ where: { userId: org.userId } });
    expect(credits).toEqual([expect.objectContaining({ amount: 5000n, remaining: 5000n, milestone: 2 })]);
    const summary = await t.http.get(api('/users/me/referrals')).set(bearer(org.accessToken)).expect(200);
    expect(summary.body).toMatchObject({
      joined: 2,
      qualified: 2,
      toNextReward: 2,
      available: { amount: '50.00' },
      programme: { enabled: true, qualifiedPerReward: 2 },
    });
    await waitFor(async () =>
      (await t.prisma.notification.count({ where: { userId: org.userId, templateKey: 'REFERRAL_REWARD' } })) >
      0
        ? true
        : null,
    );

    // The credit comes off the next plan (VAT on the rest), and is given back if that invoice is dropped.
    const plan = await t.prisma.subscriptionPlan.upsert({
      where: { code_version: { code: 'TEST_REFERRAL_PLAN', version: 1 } },
      create: {
        code: 'TEST_REFERRAL_PLAN',
        version: 1,
        name: 'Premium (referral test)',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: 30_000n,
        limits: { maxActiveGroups: 5, maxMembersPerGroup: 50, publicGroups: false },
      },
      update: {},
    });
    await dropPaidPlan(t, org.userId);
    const subscriptions = t.app.get(SubscriptionsService);
    const first = await t.prisma.$transaction((tx) => subscriptions.openInvoice(tx, org.userId, plan));
    expect(first.invoice.subtotal).toBe(25_000n);
    expect(JSON.stringify(first.invoice.lines)).toContain('Referral credit');
    expect(
      (await t.prisma.referralCredit.findFirstOrThrow({ where: { userId: org.userId } })).remaining,
    ).toBe(0n);
    const second = await t.prisma.$transaction((tx) => subscriptions.openInvoice(tx, org.userId, plan));
    expect((await t.prisma.invoice.findUniqueOrThrow({ where: { id: first.invoice.id } })).status).toBe(
      'VOID',
    );
    expect(second.invoice.subtotal).toBe(25_000n);
    expect(
      (await t.prisma.referralCredit.findFirstOrThrow({ where: { userId: org.userId } })).remaining,
    ).toBe(0n);

    await programme({
      enabled: false,
      qualifiedPerReward: 3,
      rewardAmount: '50.00',
      maxInvoiceShareBps: 5000,
    });
  });

  it('a shared referral code on a public Ekub application counts; a forged or own code does not', async () => {
    const org = await publicOrganizer(t);
    const g = await createGroup(t, org, {
      visibility: 'PUBLIC',
      rules: { maxMembers: 4, requiresJoinApproval: true },
    });
    await submit(t, g);
    const staff = await createStaff(t, 'COMPLIANCE_OFFICER');
    await t.http
      .post(api(`/admin/groups/${g.id}/verify`))
      .set(bearer(staff.accessToken))
      .send({})
      .expect(204);
    await t.app.get(DiscoveryService).refresh();

    const sharer = await verifiedUser(t);
    const referrals = t.app.get(ReferralsService);
    const code = (await t.http.get(api('/users/me/referrals')).set(bearer(sharer.accessToken)).expect(200))
      .body.code as string;
    expect(referrals.userOf(code)).toBe(sharer.userId);
    const apply = async (u: { accessToken: string }, ref: string) =>
      t.http
        .post(api(`/ekubs/${g.id}/applications`))
        .set(bearer(u.accessToken))
        .set(idem())
        .send({ agreementHash: g.hash, ref });

    const a = await verifiedUser(t);
    expectStatus(await apply(a, code), 201);
    const forged = `${code.split('.')[0]}.000000000000`;
    const b = await verifiedUser(t);
    expectStatus(await apply(b, forged), 201);
    expectStatus(await apply(sharer, code), 201);

    const rows = await t.prisma.referral.findMany({ where: { groupId: g.id } });
    expect(rows).toEqual([
      expect.objectContaining({ referrerUserId: sharer.userId, referredUserId: a.userId, status: 'JOINED' }),
    ]);
  });
});
