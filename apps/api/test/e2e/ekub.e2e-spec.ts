/**
 * Phase 3 Ekub acceptance tests: EKB-01..10 and SEC-07 (docs/13).
 */
import type { Test } from 'supertest';
import { DiscoveryService } from '../../src/modules/ekub/application/discovery.service';
import { RoundsService } from '../../src/modules/ekub/application/rounds.service';
import { RuleChangesService } from '../../src/modules/ekub/application/rule-changes.service';
import { computeSchedule, daysInMonth, parseDate } from '../../src/modules/ekub/domain/schedule';
import { CUSTODY_ENV } from '../helpers/finance';
import {
  accept,
  addisDate,
  codeInvite,
  confirm,
  createGroup,
  expectStatus,
  getGroup,
  grantRole,
  idem,
  publicOrganizer,
  readyGroup,
  rulesInput,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import {
  bearer,
  createStaff,
  createTestApp,
  registerUser,
  resetRateLimits,
  sinkMessages,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  // Public Ekubs pay the Digital Ekub account, which needs custody on. The custody-off checks
  // run on their own app below.
  t = await createTestApp(CUSTODY_ENV);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const api = (p: string) => `/api/v1${p}`;

async function activate(g: { id: string; organizer: { accessToken: string } }) {
  return t.http
    .post(api(`/ekubs/${g.id}/activate`))
    .set(bearer(g.organizer.accessToken))
    .set(idem());
}

// ====================================================================== EKB-01

describe('EKB-01 create private group', () => {
  it('creates DRAFT group with rules v1 DRAFT and an ORGANIZER membership', async () => {
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer);
    expect(g.body).toMatchObject({
      status: 'DRAFT',
      visibility: 'PRIVATE',
      operatingMode: 'TRACKING',
      rules: {
        version: 1,
        status: 'DRAFT',
        contribution: { amount: '1000.00', currency: 'ETB' },
        numberOfRounds: 3,
      },
      payoutPerRound: { amount: '3000.00', currency: 'ETB' },
      myMembership: { role: 'ORGANIZER', status: 'PENDING_CONFIRMATION', position: 1 },
    });
    expect(g.body.referenceCode).toMatch(/^EKB-[A-Z2-9]{6}$/);
    expect(g.body.allowedActions).toEqual(expect.arrayContaining(['SUBMIT', 'EDIT_RULES', 'INVITE']));
    const audit = await t.prisma.auditLog.findFirst({ where: { action: 'ekub.created', resourceId: g.id } });
    expect(audit).not.toBeNull();
  });

  it('does not offer company-managed or in-app Ekubs until custody is licensed', async () => {
    const off = await createTestApp();
    try {
      const organizer = await registerUser(off);
      await off.prisma.userProfile.create({
        data: {
          userId: organizer.userId,
          givenName: 'Sara',
          fatherName: 'Haile',
          dateOfBirth: new Date('1990-01-01'),
        },
      });
      await off.prisma.user.update({ where: { id: organizer.userId }, data: { kycLevel: 'L1_BASIC' } });
      const res = await off.http
        .post(api('/ekubs'))
        .set(bearer(organizer.accessToken))
        .set(idem())
        .send({
          name: 'Company Ekub',
          visibility: 'PRIVATE',
          operatingMode: 'TRACKING',
          rules: rulesInput({ contributionCollector: 'COMPANY' }),
        });
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('OPERATING_MODE_NOT_AVAILABLE');
      const custodial = await off.http
        .post(api('/ekubs'))
        .set(bearer(organizer.accessToken))
        .set(idem())
        .send({
          name: 'Custody',
          visibility: 'PRIVATE',
          operatingMode: 'PROVIDER_COLLECTED',
          rules: rulesInput(),
        })
        .expect(422);
      expect(custodial.body.code).toBe('OPERATING_MODE_NOT_AVAILABLE');
    } finally {
      await off.close();
    }
  });

  it('requires KYC level 1 and validates rules', async () => {
    const l0 = await registerUser(t);
    const res = await t.http
      .post(api('/ekubs'))
      .set(bearer(l0.accessToken))
      .set(idem())
      .send({ name: 'No KYC', visibility: 'PRIVATE', operatingMode: 'TRACKING', rules: rulesInput() })
      .expect(403);
    expect(res.body.code).toBe('KYC_LEVEL_INSUFFICIENT');

    const organizer = await verifiedUser(t);
    const bad = await t.http
      .post(api('/ekubs'))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({
        name: 'Bad',
        visibility: 'PRIVATE',
        operatingMode: 'TRACKING',
        rules: rulesInput({ startDate: addisDate(0) }),
      })
      .expect(400);
    expect(bad.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'rules.startDate' })]),
    );
  });

  it('PATCH needs If-Match; a rules edit resets confirmations', async () => {
    const { g, members } = await readyGroup(t);
    const before = await getGroup(t, g.organizer, g.id);
    expect(before.status).toBe('READY');
    await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(g.organizer.accessToken))
      .send({ name: 'Renamed' })
      .expect(428);
    await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(g.organizer.accessToken))
      .set('If-Match', 'W/"0"')
      .send({ name: 'Renamed' })
      .expect(412);
    const res = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(g.organizer.accessToken))
      .set('If-Match', before.etag)
      .send({ rules: { gracePeriodHours: 12 } })
      .expect(200);
    expect(res.body.status).toBe('RECRUITING');
    expect(res.body.rules.agreement.hash).not.toBe(g.hash);
    const statuses = await t.prisma.membership.findMany({
      where: { groupId: g.id },
      select: { status: true },
    });
    expect(statuses.every((m) => m.status === 'PENDING_CONFIRMATION')).toBe(true);
    // The old hash is refused; the new one confirms.
    expect((await confirm(t, members[1]!, g.id, g.hash)).body.code).toBe('AGREEMENT_HASH_MISMATCH');
    expectStatus(await confirm(t, members[1]!, g.id, res.body.rules.agreement.hash), 200);
  });
});

// ====================================================================== EKB-02

describe('EKB-02 create public group', () => {
  it('verified organizer (L2 + ORGANIZER role) can; others cannot', async () => {
    const org = await publicOrganizer(t);
    const g = await createGroup(t, org, { visibility: 'PUBLIC' });
    expect(g.body.visibility).toBe('PUBLIC');
    expect(g.body.rules.contributionCollector).toBe('COMPANY');

    // Members of a public Ekub pay Digital Ekub, never the organizer or each winner.
    for (const collector of ['ORGANIZER', 'RECIPIENT_DIRECT']) {
      const other = await t.http
        .post(api('/ekubs'))
        .set(bearer(org.accessToken))
        .set(idem())
        .send({
          name: 'Public, paid to the organizer',
          visibility: 'PUBLIC',
          operatingMode: 'TRACKING',
          rules: rulesInput({ contributionCollector: collector }),
        })
        .expect(400);
      expect(other.body.errors).toEqual([
        expect.objectContaining({ field: 'rules.contributionCollector', code: 'PUBLIC_EKUB_COMPANY_ONLY' }),
      ]);
    }
    // Nor can a public Ekub's rules be switched to the organizer afterwards.
    const edit = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(org.accessToken))
      .set('If-Match', g.body.etag)
      .send({ rules: { contributionCollector: 'ORGANIZER' } })
      .expect(400);
    expect(edit.body.errors[0]).toMatchObject({ code: 'PUBLIC_EKUB_COMPANY_ONLY' });

    const l1 = await verifiedUser(t);
    const res = await t.http
      .post(api('/ekubs'))
      .set(bearer(l1.accessToken))
      .set(idem())
      .send({ name: 'Public try', visibility: 'PUBLIC', operatingMode: 'TRACKING', rules: rulesInput() })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');

    const l2NoRole = await verifiedUser(t, 'L2_VERIFIED');
    await t.http
      .post(api('/ekubs'))
      .set(bearer(l2NoRole.accessToken))
      .set(idem())
      .send({ name: 'Public try', visibility: 'PUBLIC', operatingMode: 'TRACKING', rules: rulesInput() })
      .expect(403);

    // Role and KYC without a plan that includes public groups.
    const noPlan = await verifiedUser(t, 'L2_VERIFIED');
    await grantRole(t, noPlan.userId, 'ORGANIZER');
    const planless = await t.http
      .post(api('/ekubs'))
      .set(bearer(noPlan.accessToken))
      .set(idem())
      .send({ name: 'Public try', visibility: 'PUBLIC', operatingMode: 'TRACKING', rules: rulesInput() })
      .expect(403);
    expect(planless.body.code).toBe('PLAN_LIMIT_REACHED');
  });

  it('is refused with the feature flag off', async () => {
    const off = await createTestApp({ PUBLIC_EKUB_ENABLED: 'false' });
    try {
      const org = await registerUser(off);
      await off.prisma.userProfile.create({
        data: {
          userId: org.userId,
          givenName: 'Sara',
          fatherName: 'Haile',
          dateOfBirth: new Date('1990-01-01'),
        },
      });
      await off.prisma.user.update({ where: { id: org.userId }, data: { kycLevel: 'L2_VERIFIED' } });
      const res = await off.http
        .post(api('/ekubs'))
        .set(bearer(org.accessToken))
        .set(idem())
        .send({ name: 'Flag off', visibility: 'PUBLIC', operatingMode: 'TRACKING', rules: rulesInput() })
        .expect(422);
      expect(res.body.code).toBe('PUBLIC_EKUB_DISABLED');
      await off.http.get(api('/discovery/ekubs')).set(bearer(org.accessToken)).expect(422);
    } finally {
      await off.close();
    }
  });
});

// ====================================================================== EKB-03

describe('EKB-03 invitations', () => {
  it('link, code and direct invitations create memberships; secrets are stored hashed', async () => {
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer, { rules: { maxMembers: 5 } });
    await submit(t, g);

    const link = await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ channel: 'LINK', maxUses: 2 })
      .expect(201);
    const token = String(link.body.link).split('/i/')[1]!;
    const stored = await t.prisma.invitation.findUniqueOrThrow({ where: { id: link.body.id } });
    expect(stored.tokenHash).not.toContain(token);

    const viaLink = await verifiedUser(t);
    const preview = await t.http
      .post(api('/invitations/preview'))
      .set(bearer(viaLink.accessToken))
      .send({ token })
      .expect(200);
    expect(preview.body).toMatchObject({ groupId: g.id, capacityLeft: 4 });
    expect(JSON.stringify(preview.body)).not.toMatch(/\+251/);
    const m1 = expectStatus(await accept(t, viaLink, { token }, g.hash), 201);
    expect(m1.body).toMatchObject({ status: 'CONFIRMED', joinSource: 'INVITATION' });

    const code = await codeInvite(t, g, 1);
    const viaCode = await verifiedUser(t);
    expectStatus(await accept(t, viaCode, { code: code.toLowerCase().replace('-', '') }, g.hash), 201);
    // maxUses exhausted.
    const late = await verifiedUser(t);
    expect((await accept(t, late, { code }, g.hash)).body.code).toBe('INVITATION_NOT_FOUND');

    // DIRECT: SMS to the invitee; only that phone may use it.
    const invitee = await verifiedUser(t);
    const direct = await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ channel: 'DIRECT', phone: invitee.phone.national })
      .expect(201);
    expect(direct.body.link).toBeUndefined();
    const sms = await waitFor(async () =>
      (await sinkMessages(t, invitee.phone.e164)).find((m) => m.body.includes('/i/')),
    );
    const directToken = sms.body.match(/\/i\/([A-Za-z0-9_-]+)/)![1]!;
    const stranger = await verifiedUser(t);
    expect((await accept(t, stranger, { token: directToken }, g.hash)).body.code).toBe(
      'INVITATION_NOT_FOUND',
    );
    expectStatus(await accept(t, invitee, { token: directToken }, g.hash), 201);
    // A member cannot join twice.
    const again = await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ channel: 'LINK' })
      .expect(201);
    const againToken = String(again.body.link).split('/i/')[1]!;
    expect((await accept(t, viaLink, { token: againToken }, g.hash)).status).toBe(409);
  });

  it('expired and revoked invitations are not found (no oracle); expired DIRECT is reported as expired', async () => {
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer);
    await submit(t, g);
    const u = await verifiedUser(t);

    const code = await codeInvite(t, g);
    await t.prisma.invitation.updateMany({
      where: { groupId: g.id, channel: 'CODE' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await t.http
      .post(api('/invitations/preview'))
      .set(bearer(u.accessToken))
      .send({ code })
      .expect(404);
    expect(expired.body.code).toBe('INVITATION_NOT_FOUND');

    const link = await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ channel: 'LINK' })
      .expect(201);
    await t.http
      .delete(api(`/invitations/${link.body.id}`))
      .set(bearer(organizer.accessToken))
      .expect(204);
    const token = String(link.body.link).split('/i/')[1]!;
    expect((await accept(t, u, { token }, g.hash)).body.code).toBe('INVITATION_NOT_FOUND');

    await t.http
      .post(api(`/ekubs/${g.id}/invitations`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ channel: 'DIRECT', phone: u.phone.national })
      .expect(201);
    const sms = await waitFor(async () =>
      (await sinkMessages(t, u.phone.e164)).find((m) => m.body.includes('/i/')),
    );
    await t.prisma.invitation.updateMany({
      where: { groupId: g.id, channel: 'DIRECT' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const directToken = sms.body.match(/\/i\/([A-Za-z0-9_-]+)/)![1]!;
    const res = await t.http
      .post(api('/invitations/preview'))
      .set(bearer(u.accessToken))
      .send({ token: directToken })
      .expect(410);
    expect(res.body.code).toBe('INVITATION_EXPIRED');
  });
});

// ====================================================================== EKB-04

describe('EKB-04 public discovery and applications', () => {
  async function publicGroup(maxMembers = 3) {
    const org = await publicOrganizer(t);
    const g = await createGroup(t, org, {
      visibility: 'PUBLIC',
      rules: { maxMembers, requiresJoinApproval: true },
    });
    await submit(t, g);
    expect((await getGroup(t, org, g.id)).status).toBe('PENDING_REVIEW');
    const staff = await createStaff(t, 'COMPLIANCE_OFFICER');
    await t.http
      .post(api(`/admin/groups/${g.id}/verify`))
      .set(bearer(staff.accessToken))
      .send({})
      .expect(204);
    await t.app.get(DiscoveryService).refresh();
    return g;
  }

  async function apply(u: { accessToken: string }, groupId: string, hash: string) {
    return t.http
      .post(api(`/ekubs/${groupId}/applications`))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ agreementHash: hash });
  }

  it('lists verified recruiting groups with a strict whitelist; apply, reject, approve, withdraw', async () => {
    const g = await publicGroup(4);
    const browser = await verifiedUser(t);
    const list = await t.http
      .get(api('/discovery/ekubs?limit=100&sort=-createdAt'))
      .set(bearer(browser.accessToken))
      .expect(200);
    const item = list.body.data.find((d: { id: string }) => d.id === g.id);
    expect(item).toMatchObject({
      availableSlots: 3,
      contribution: { amount: '1000.00' },
      verificationStatus: 'VERIFIED',
    });
    expect(Object.keys(item.organizer).sort()).toEqual([
      'displayName',
      'groupsCompleted',
      'trust',
      'verified',
    ]);
    expect(Object.keys(item.organizer.trust).sort()).toEqual([
      'late',
      'level',
      'missed',
      'onTime',
      'score',
      'stars',
      'trustedPayer',
    ]);
    expect(JSON.stringify(list.body)).not.toMatch(/\+251|phone/i);

    const elig = await t.http
      .get(api(`/discovery/ekubs/${g.id}/eligibility`))
      .set(bearer(browser.accessToken))
      .expect(200);
    expect(elig.body.eligible).toBe(true);

    // Applicant sees a preview only.
    const a1 = await verifiedUser(t);
    const app1 = expectStatus(await apply(a1, g.id, g.hash), 201);
    expect(app1.body.status).toBe('SUBMITTED');
    expect((await apply(a1, g.id, g.hash)).body.code).toBe('APPLICATION_ALREADY_OPEN');
    expect((await getGroup(t, a1, g.id)).access).toBe('PREVIEW');

    const listForOrg = await t.http
      .get(api(`/ekubs/${g.id}/applications`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(JSON.stringify(listForOrg.body)).not.toMatch(/\+251/);
    await t.http
      .post(api(`/applications/${app1.body.id}/reject`))
      .set(bearer(g.organizer.accessToken))
      .send({ reasonCode: 'NOT_A_FIT' })
      .expect(200);
    await t.http
      .post(api(`/applications/${app1.body.id}/approve`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .expect(409);

    const a2 = await verifiedUser(t);
    const app2 = expectStatus(await apply(a2, g.id, g.hash), 201);
    const approved = await t.http
      .post(api(`/applications/${app2.body.id}/approve`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .expect(200);
    expect(approved.body.status).toBe('APPROVED');
    expect((await getGroup(t, a2, g.id)).myMembership).toMatchObject({
      status: 'PENDING_CONFIRMATION',
      role: 'MEMBER',
    });

    const a3 = await verifiedUser(t);
    const app3 = expectStatus(await apply(a3, g.id, g.hash), 201);
    await t.http
      .post(api(`/applications/${app3.body.id}/withdraw`))
      .set(bearer(a3.accessToken))
      .expect(200);
    await t.http
      .post(api(`/applications/${app3.body.id}/withdraw`))
      .set(bearer(a3.accessToken))
      .expect(409);
    const mine = await t.http.get(api('/users/me/applications')).set(bearer(a3.accessToken)).expect(200);
    expect(mine.body.data[0]).toMatchObject({ id: app3.body.id, status: 'WITHDRAWN' });
  });

  it('waitlists when full and never exceeds capacity under concurrent approvals', async () => {
    const g = await publicGroup(3);
    const applicants = await Promise.all([verifiedUser(t), verifiedUser(t), verifiedUser(t)]);
    const apps = [];
    for (const a of applicants) apps.push(expectStatus(await apply(a, g.id, g.hash), 201).body);

    // Two slots left, three approvals at once: exactly two succeed.
    const results = await Promise.all(
      apps.map((a) =>
        t.http
          .post(api(`/applications/${a.id}/approve`))
          .set(bearer(g.organizer.accessToken))
          .set(idem()),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(2);
    const loser = results.find((r) => r.status !== 200)!;
    expect(loser.status).toBe(409);
    const live = await t.prisma.membership.count({
      where: { groupId: g.id, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED', 'ACTIVE', 'SUSPENDED'] } },
    });
    expect(live).toBe(3);
    const group = await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } });
    expect(group.memberCount).toBe(3);
    // The remaining open application was waitlisted when the group filled up.
    const leftover = await t.prisma.membershipApplication.findMany({
      where: { groupId: g.id, status: 'WAITLISTED' },
    });
    expect(leftover).toHaveLength(1);

    const late = await verifiedUser(t);
    const w = expectStatus(await apply(late, g.id, g.hash), 201);
    expect(w.body).toMatchObject({ status: 'WAITLISTED', waitlistPosition: 2 });
  });
});

// ====================================================================== EKB-05 / SEC-07

describe('EKB-05 / SEC-07 no access across groups (404 on every :id route)', () => {
  it("other users and other groups' organizers get 404, never 403", async () => {
    const { g } = await readyGroup(t);
    const invitation = await t.prisma.invitation.findFirstOrThrow({ where: { groupId: g.id } });
    const other = await verifiedUser(t);
    const otherGroup = await createGroup(t, other); // organizer of a different group

    // Make a round, a proposal-ready state and an application exist for the target ids.
    expectStatus(await activate(g), 200);
    const round = await t.prisma.round.findFirstOrThrow({ where: { groupId: g.id } });
    const proposal = await t.http
      .post(api(`/ekubs/${g.id}/rule-changes`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ changes: { gracePeriodHours: 12 }, reason: 'Shorter grace', consentRequirement: 'UNANIMOUS' })
      .expect(201);

    const pub = await publicOrganizer(t);
    const pg = await createGroup(t, pub, { visibility: 'PUBLIC' });
    await submit(t, pg);
    const staff = await createStaff(t, 'COMPLIANCE_OFFICER');
    await t.http
      .post(api(`/admin/groups/${pg.id}/verify`))
      .set(bearer(staff.accessToken))
      .send({})
      .expect(204);
    const applicant = await verifiedUser(t);
    const application = expectStatus(
      await t.http
        .post(api(`/ekubs/${pg.id}/applications`))
        .set(bearer(applicant.accessToken))
        .set(idem())
        .send({ agreementHash: pg.hash }),
      201,
    ).body;
    const membershipId = (
      await t.prisma.membership.findFirstOrThrow({ where: { groupId: g.id, role: 'MEMBER' } })
    ).id;
    const hash = '0'.repeat(64);

    const probes: Array<[string, string, object?]> = [
      ['get', `/ekubs/${g.id}`],
      ['patch', `/ekubs/${g.id}`, { name: 'Hijack' }],
      ['post', `/ekubs/${g.id}/submit`],
      ['post', `/ekubs/${g.id}/positions`, { order: 'JOIN_ORDER' }],
      ['post', `/ekubs/${g.id}/activate`],
      ['post', `/ekubs/${g.id}/cancel`, {}],
      ['get', `/ekubs/${g.id}/members`],
      ['post', `/ekubs/${g.id}/members/me/confirm`, { agreementHash: hash }],
      ['patch', `/ekubs/${g.id}/members/${membershipId}`, { role: 'GROUP_ADMIN' }],
      ['delete', `/ekubs/${g.id}/members/${membershipId}`, { reasonCode: 'X_REASON' }],
      ['post', `/ekubs/${g.id}/exit`],
      ['get', `/ekubs/${g.id}/announcements`],
      ['post', `/ekubs/${g.id}/announcements`, { title: 'Hi', body: 'Pay now' }],
      ['get', `/ekubs/${g.id}/invitations`],
      ['post', `/ekubs/${g.id}/invitations`, { channel: 'LINK' }],
      ['post', `/ekubs/${g.id}/applications`, { agreementHash: hash }],
      ['get', `/ekubs/${g.id}/applications`],
      ['get', `/ekubs/${g.id}/rule-changes`],
      ['post', `/ekubs/${g.id}/rule-changes`, { changes: { gracePeriodHours: 6 }, reason: 'take over' }],
      ['get', `/ekubs/${g.id}/rounds`],
      ['get', `/rounds/${round.id}`],
      ['get', `/rule-changes/${proposal.body.id}`],
      ['post', `/rule-changes/${proposal.body.id}/consent`, { decision: 'REJECT', agreementHash: hash }],
      ['delete', `/invitations/${invitation.id}`],
      ['post', `/applications/${application.id}/approve`],
      ['post', `/applications/${application.id}/reject`, { reasonCode: 'NOPE_X' }],
      ['post', `/applications/${application.id}/withdraw`],
      ['get', `/discovery/ekubs/${g.id}`],
    ];
    // `other` organizes a different group: being an organizer elsewhere grants nothing here.
    for (const caller of [other]) {
      for (const [method, path, body] of probes) {
        let req = (t.http as unknown as Record<string, (u: string) => Test>)[method]!(api(path))
          .set(bearer(caller.accessToken))
          .set(idem())
          .set('If-Match', 'W/"1"');
        if (body) req = req.send(body);
        const res = await req;
        expect({ path: `${method.toUpperCase()} ${path}`, status: res.status }).toEqual({
          path: `${method.toUpperCase()} ${path}`,
          status: 404,
        });
      }
    }
    // The other group's organizer has no reach either, and nothing changed.
    expect(otherGroup.id).not.toBe(g.id);
    const unchanged = await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } });
    expect(unchanged.name).toBe(g.body.name);
    // No action by the intruder succeeded anywhere in the target groups.
    expect(
      await t.prisma.auditLog.count({ where: { actorId: other.userId, groupId: { in: [g.id, pg.id] } } }),
    ).toBe(0);
  });
});

// ====================================================================== EKB-08

describe('EKB-08 activation preconditions fail individually', () => {
  it('reports the exact failed check', async () => {
    const { g, members } = await readyGroup(t);
    const rules = await t.prisma.ekubRuleVersion.findFirstOrThrow({ where: { groupId: g.id } });
    const member = await t.prisma.membership.findFirstOrThrow({ where: { groupId: g.id, role: 'MEMBER' } });

    const expectFailed = async (check: string) => {
      const res = await activate(g);
      expect({ status: res.status, code: res.body.code, failed: res.body.failedChecks }).toEqual({
        status: 422,
        code: 'ACTIVATION_PRECONDITION_FAILED',
        failed: [check],
      });
    };

    // ALL_CONFIRMED
    await t.prisma.membership.update({ where: { id: member.id }, data: { status: 'PENDING_CONFIRMATION' } });
    await expectFailed('ALL_CONFIRMED');
    await t.prisma.membership.update({ where: { id: member.id }, data: { status: 'CONFIRMED' } });

    // POSITIONS_COMPLETE
    const pos = await t.prisma.payoutPosition.findFirstOrThrow({ where: { membershipId: member.id } });
    await t.prisma.payoutPosition.delete({ where: { id: pos.id } });
    await expectFailed('POSITIONS_COMPLETE');
    await t.prisma.payoutPosition.create({
      data: { groupId: g.id, membershipId: member.id, position: pos.position, method: pos.method },
    });

    // MEMBERS_KYC
    await t.prisma.user.update({ where: { id: members[1]!.userId }, data: { kycLevel: 'L0_PHONE' } });
    await expectFailed('MEMBERS_KYC');
    await t.prisma.user.update({ where: { id: members[1]!.userId }, data: { kycLevel: 'L1_BASIC' } });

    // MEMBERS_ACTIVE
    await t.prisma.user.update({ where: { id: members[2]!.userId }, data: { status: 'SUSPENDED' } });
    await expectFailed('MEMBERS_ACTIVE');
    await t.prisma.user.update({ where: { id: members[2]!.userId }, data: { status: 'ACTIVE' } });

    // START_DATE (rules are still DRAFT and editable in the database)
    await t.prisma.ekubRuleVersion.update({
      where: { id: rules.id },
      data: { startDate: new Date(`${addisDate(-1)}T00:00:00Z`) },
    });
    await expectFailed('START_DATE');
    await t.prisma.ekubRuleVersion.update({ where: { id: rules.id }, data: { startDate: rules.startDate } });

    // GROUP_STATUS
    await t.prisma.ekubGroup.update({ where: { id: g.id }, data: { status: 'DRAFT' } });
    await expectFailed('GROUP_STATUS');
    await t.prisma.ekubGroup.update({ where: { id: g.id }, data: { status: 'READY' } });

    // MEMBER_COUNT: a member leaves before activation.
    await t.http
      .post(api(`/ekubs/${g.id}/exit`))
      .set(bearer(members[2]!.accessToken))
      .set(idem())
      .expect(204);
    await expectFailed('MEMBER_COUNT');
    expect(await t.prisma.round.count({ where: { groupId: g.id } })).toBe(0);
  });

  it('only the organizer may activate', async () => {
    const { g, members } = await readyGroup(t);
    const res = await t.http
      .post(api(`/ekubs/${g.id}/activate`))
      .set(bearer(members[1]!.accessToken))
      .set(idem())
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
});

// ====================================================================== EKB-09

describe('EKB-09 activation output', () => {
  it('creates N rounds and N×N obligations matching the Addis schedule, locks positions and opens ledger accounts', async () => {
    const { g, members } = await readyGroup(t);
    const res = expectStatus(await activate(g), 200);
    expect(res.body.status).toBe('ACTIVE');
    expect(res.body.rounds).toHaveLength(3);

    const rules = await t.prisma.ekubRuleVersion.findFirstOrThrow({ where: { groupId: g.id } });
    expect(rules.status).toBe('ACTIVE');
    const expected = computeSchedule({
      startDate: rules.startDate.toISOString().slice(0, 10),
      frequency: rules.frequency,
      numberOfRounds: 3,
      deadlineOffsetDays: 2,
      deadlineLocalTime: '18:00',
      gracePeriodHours: 24,
      payoutOffsetDays: 1,
      timezone: 'Africa/Addis_Ababa',
    });
    const rounds = await t.prisma.round.findMany({
      where: { groupId: g.id },
      orderBy: { roundNumber: 'asc' },
    });
    const positions = await t.prisma.payoutPosition.findMany({ where: { groupId: g.id } });
    for (const [i, r] of rounds.entries()) {
      expect(r.contributionDeadline.toISOString()).toBe(expected[i]!.contributionDeadline.toISOString());
      expect(r.scheduledPayoutAt.toISOString()).toBe(expected[i]!.scheduledPayoutAt.toISOString());
      expect(r.expectedPoolAmount).toBe(300_000n);
      expect(r.recipientMembershipId).toBe(positions.find((p) => p.position === r.roundNumber)!.membershipId);
    }
    expect(
      await t.prisma.contributionObligation.count({
        where: { groupId: g.id, amountDue: 100_000n, status: 'SCHEDULED' },
      }),
    ).toBe(9);
    expect(positions.every((p) => p.lockedAt !== null)).toBe(true);
    const memberships = await t.prisma.membership.findMany({ where: { groupId: g.id } });
    expect(memberships.every((m) => m.status === 'ACTIVE')).toBe(true);
    const accounts = await t.prisma.ledgerAccount.findMany({ where: { ownerType: 'GROUP', ownerId: g.id } });
    expect(accounts.map((a) => a.code).sort()).toEqual([
      `TRACKING:ASSET:MEMBER_PAID_OFFPLATFORM:${g.id}`,
      `TRACKING:LIABILITY:GROUP_POOL:${g.id}`,
    ]);
    // Members can read rounds; the recipient display names come from profiles.
    const list = await t.http
      .get(api(`/ekubs/${g.id}/rounds`))
      .set(bearer(members[2]!.accessToken))
      .expect(200);
    expect(list.body[0]).toMatchObject({
      roundNumber: 1,
      expectedPool: { amount: '3000.00' },
      outstandingCount: 3,
    });
    // A second activation is refused.
    expect((await activate(g)).body.code).toBe('GROUP_ALREADY_ACTIVE');
  });

  it('a round already due opens as soon as someone opens the Ekub, without waiting for the daily job', async () => {
    const one = await readyGroup(t);
    const two = await readyGroup(t);
    expectStatus(await activate(one.g), 200);
    expectStatus(await activate(two.g), 200);
    const firstRound = (groupId: string) =>
      t.prisma.round.findFirstOrThrow({ where: { groupId, roundNumber: 1 } });
    const past = new Date(Date.now() - 60_000);
    for (const g of [one.g, two.g]) {
      await t.prisma.round.update({ where: { id: (await firstRound(g.id)).id }, data: { startsAt: past } });
    }
    const opened = async (groupId: string) =>
      t.prisma.outboxEvent.count({
        where: { aggregateId: (await firstRound(groupId)).id, eventType: 'round.opened' },
      });

    // A member opens the Ekub page: round 1 is open on that same page, its payments due.
    const page = await t.http
      .get(api(`/ekubs/${one.g.id}`))
      .set(bearer(one.members[1]!.accessToken))
      .expect(200);
    expect(page.body.status).toBe('ACTIVE');
    expect((await firstRound(one.g.id)).status).toBe('COLLECTING');
    expect(
      await t.prisma.contributionObligation.count({
        where: { groupId: one.g.id, roundId: (await firstRound(one.g.id)).id, status: 'DUE' },
      }),
    ).toBe(3);
    const rounds = await t.http
      .get(api(`/ekubs/${one.g.id}/rounds`))
      .set(bearer(one.members[1]!.accessToken))
      .expect(200);
    expect(rounds.body[0]).toMatchObject({ roundNumber: 1, status: 'COLLECTING' });
    // Opening it again sends no second "round opened" message.
    await t.http
      .get(api(`/ekubs/${one.g.id}`))
      .set(bearer(one.members[2]!.accessToken))
      .expect(200);
    expect(await opened(one.g.id)).toBe(1);

    // Only the reader's own Ekubs open: the other Ekub waits for its own members (or the daily job).
    expect((await firstRound(two.g.id)).status).toBe('SCHEDULED');
    // The pay screen opens the member's due rounds too.
    const mine = await t.http
      .get(api(`/contributions?groupId=${two.g.id}&status=DUE`))
      .set(bearer(two.members[1]!.accessToken))
      .expect(200);
    expect(mine.body.data).toHaveLength(1);
    expect((await firstRound(two.g.id)).status).toBe('COLLECTING');
    expect(await opened(two.g.id)).toBe(1);
    // The daily job finds nothing left to open.
    const ticks = t.app.get(RoundsService);
    expect(await ticks.openDueRounds({ groupId: one.g.id })).toBe(0);
    expect(await ticks.openDueRounds({ groupId: two.g.id })).toBe(0);
  });

  it('several payments a round: 4 weekly payments per member, the pot after the 4th, each payment opens on its day', async () => {
    const { g, members } = await readyGroup(t, { rules: { paymentsPerRound: 4 } });
    expect(g.body.rules.paymentsPerRound).toBe(4);
    // 1,000 birr × 3 members × 4 payments.
    expect(g.body.payoutPerRound).toEqual({ amount: '12000.00', currency: 'ETB' });
    expect(g.body.rules.agreement.translations).toBeNull(); // the test agreement is custom text
    expectStatus(await activate(g), 200);

    const rules = await t.prisma.ekubRuleVersion.findFirstOrThrow({ where: { groupId: g.id } });
    expect(rules.paymentsPerRound).toBe(4);
    const expected = computeSchedule({
      startDate: rules.startDate.toISOString().slice(0, 10),
      frequency: 'WEEKLY',
      numberOfRounds: 3,
      deadlineOffsetDays: 2,
      deadlineLocalTime: '18:00',
      gracePeriodHours: 24,
      payoutOffsetDays: 1,
      timezone: 'Africa/Addis_Ababa',
      paymentsPerRound: 4,
    });
    const rounds = await t.prisma.round.findMany({
      where: { groupId: g.id },
      orderBy: { roundNumber: 'asc' },
    });
    expect(rounds).toHaveLength(3);
    for (const [i, r] of rounds.entries()) {
      expect(r.expectedPoolAmount).toBe(1_200_000n);
      expect(r.startsAt.toISOString()).toBe(expected[i]!.startsAt.toISOString());
      expect(r.contributionDeadline.toISOString()).toBe(expected[i]!.contributionDeadline.toISOString());
    }
    // Round 2 opens four weeks after round 1.
    expect(rounds[1]!.startsAt.getTime() - rounds[0]!.startsAt.getTime()).toBe(28 * 86_400_000);
    const r1 = rounds[0]!;
    const obligations = await t.prisma.contributionObligation.findMany({
      where: { roundId: r1.id },
      orderBy: [{ installmentNumber: 'asc' }],
    });
    expect(obligations).toHaveLength(12);
    expect(await t.prisma.contributionObligation.count({ where: { groupId: g.id } })).toBe(36);
    for (const o of obligations) {
      const p = expected[0]!.installments[o.installmentNumber - 1]!;
      expect(o.dueAt.toISOString()).toBe(p.deadline.toISOString());
      expect(o.graceEndsAt.toISOString()).toBe(p.graceEndsAt.toISOString());
      expect(o.opensAt?.toISOString() ?? null).toBe(
        o.installmentNumber === 1 ? null : p.startsAt.toISOString(),
      );
    }

    // The round opens: only its first payment is due.
    const past = new Date(Date.now() - 60_000);
    await t.prisma.round.update({ where: { id: r1.id }, data: { startsAt: past } });
    const ticks = t.app.get(RoundsService);
    await ticks.openDueRounds();
    const due = (n: number) =>
      t.prisma.contributionObligation.count({
        where: { roundId: r1.id, installmentNumber: n, status: 'DUE' },
      });
    expect(await due(1)).toBe(3);
    expect(await due(2)).toBe(0);
    // The second payment's day comes: it opens by itself, and members hear about it.
    await t.prisma.contributionObligation.updateMany({
      where: { roundId: r1.id, installmentNumber: 2 },
      data: { opensAt: past },
    });
    expect(await ticks.openDueRounds()).toBe(1);
    expect(await due(2)).toBe(3);
    expect(await due(3)).toBe(0);
    expect(
      await t.prisma.outboxEvent.count({ where: { aggregateId: r1.id, eventType: 'round.payment_opened' } }),
    ).toBe(1);

    // "Week 2 of 4" on the member's own payments and on the round.
    const mine = await t.http
      .get(api(`/contributions?groupId=${g.id}&status=DUE`))
      .set(bearer(members[1]!.accessToken))
      .expect(200);
    expect(mine.body.data.map((o: { installmentNumber: number }) => o.installmentNumber)).toEqual([1, 2]);
    expect(mine.body.data[1]).toMatchObject({ paymentsPerRound: 4, frequency: 'WEEKLY', roundNumber: 1 });
    const list = await t.http
      .get(api(`/ekubs/${g.id}/rounds`))
      .set(bearer(members[1]!.accessToken))
      .expect(200);
    expect(list.body[0]).toMatchObject({
      paymentsPerRound: 4,
      currentPayment: 2,
      expectedPool: { amount: '12000.00' },
      outstandingCount: 12,
    });
    // The organizer's table has a box per payment.
    const sheet = await t.http
      .get(api(`/ekubs/${g.id}/payment-sheet`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(sheet.body.group.paymentsPerRound).toBe(4);
    expect(sheet.body.cells).toHaveLength(36);
    expect(
      sheet.body.cells
        .filter((c: { roundNumber: number }) => c.roundNumber === 1)
        .map((c: { installmentNumber: number }) => c.installmentNumber)
        .sort(),
    ).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);

    // The pot waits for every payment of the round, not only the open ones.
    await t.prisma.contributionObligation.updateMany({
      where: { roundId: r1.id, installmentNumber: { in: [1, 2] } },
      data: { status: 'SETTLED', settledAt: new Date() },
    });
    await ticks.evaluateDeadlines();
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe('COLLECTING');
    await t.prisma.contributionObligation.updateMany({
      where: { roundId: r1.id },
      data: { status: 'SETTLED', settledAt: new Date() },
    });
    await ticks.evaluateDeadlines();
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe(
      'COLLECTION_COMPLETE',
    );
  });

  it('clamps monthly rounds that start on a month end', async () => {
    // The next 31-day month end at least 2 days away whose following month is shorter.
    let date = addisDate(2);
    for (;;) {
      const { y, m } = parseDate(date);
      const end = `${y}-${String(m).padStart(2, '0')}-31`;
      const nextMonthDays = daysInMonth(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1);
      if (daysInMonth(y, m) === 31 && nextMonthDays < 31 && end >= date) {
        date = end;
        break;
      }
      date = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
    }
    const { g } = await readyGroup(t, { rules: { frequency: 'MONTHLY', startDate: date, maxMembers: 2 } });
    expectStatus(await activate(g), 200);
    const rounds = await t.prisma.round.findMany({
      where: { groupId: g.id },
      orderBy: { roundNumber: 'asc' },
    });
    const local = rounds.map((r) => new Date(r.startsAt.getTime() + 3 * 3600_000).toISOString().slice(0, 10));
    const { y, m } = parseDate(date);
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    expect(local).toEqual([date, `${ny}-${String(nm).padStart(2, '0')}-${daysInMonth(ny, nm)}`]);
  });

  it('round ticks: opening makes obligations DUE; deadlines make them OVERDUE then DEFAULTED and suspend the member', async () => {
    const { g } = await readyGroup(t, { rules: { lateFee: { type: 'BASIS_POINTS', basisPoints: 500 } } });
    expectStatus(await activate(g), 200);
    const r1 = await t.prisma.round.findFirstOrThrow({ where: { groupId: g.id, roundNumber: 1 } });
    const past = new Date(Date.now() - 60_000);
    await t.prisma.round.update({ where: { id: r1.id }, data: { startsAt: past } });
    const rounds = t.app.get(RoundsService);
    await rounds.openDueRounds();
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe('COLLECTING');
    expect(await t.prisma.contributionObligation.count({ where: { roundId: r1.id, status: 'DUE' } })).toBe(3);

    await t.prisma.contributionObligation.updateMany({
      where: { roundId: r1.id },
      data: { graceEndsAt: past },
    });
    await t.prisma.round.update({ where: { id: r1.id }, data: { graceEndsAt: past } });
    await rounds.evaluateDeadlines();
    const overdue = await t.prisma.contributionObligation.findMany({ where: { roundId: r1.id } });
    expect(overdue.every((o) => o.status === 'OVERDUE' && o.isLate && o.lateFeeDue === 5_000n)).toBe(true);
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe('OVERDUE');

    const longAgo = new Date(Date.now() - 15 * 86_400_000);
    await t.prisma.contributionObligation.updateMany({
      where: { roundId: r1.id },
      data: { graceEndsAt: longAgo },
    });
    await rounds.evaluateDeadlines();
    expect(
      await t.prisma.contributionObligation.count({ where: { roundId: r1.id, status: 'DEFAULTED' } }),
    ).toBe(3);
    expect(await t.prisma.membership.count({ where: { groupId: g.id, status: 'SUSPENDED' } })).toBe(3);
    const members = await t.http
      .get(api(`/ekubs/${g.id}/members`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(members.body.every((m: { standing: string }) => m.standing === 'DEFAULTED')).toBe(true);
  });
});

// ====================================================================== EKB-06

describe('EKB-06 rules are locked after activation', () => {
  it('PATCH of rules returns RULES_LOCKED_USE_PROPOSAL and the database refuses direct updates', async () => {
    const { g } = await readyGroup(t);
    expectStatus(await activate(g), 200);
    const view = await getGroup(t, g.organizer, g.id);
    const res = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(g.organizer.accessToken))
      .set('If-Match', view.etag)
      .send({ rules: { contributionAmount: '2000.00' } })
      .expect(422);
    expect(res.body.code).toBe('RULES_LOCKED_USE_PROPOSAL');
    // Name and description stay editable.
    await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(g.organizer.accessToken))
      .set('If-Match', view.etag)
      .send({ description: 'Weekly savings among friends' })
      .expect(200);
    await expect(
      t.prisma
        .$executeRaw`UPDATE ekub_rules SET contribution_amount = 1 WHERE group_id = ${g.id}::uuid AND status = 'ACTIVE'`,
    ).rejects.toThrow();
  });
});

// ====================================================================== EKB-07

describe('EKB-07 rule-change proposals', () => {
  async function activeGroupWithOpenRound() {
    const ready = await readyGroup(t);
    expectStatus(await activate(ready.g), 200);
    await t.prisma.round.updateMany({
      where: { groupId: ready.g.id, roundNumber: 1 },
      data: { startsAt: new Date(Date.now() - 60_000) },
    });
    await t.app.get(RoundsService).openDueRounds();
    return ready;
  }

  async function propose(
    g: { id: string; organizer: { accessToken: string } },
    changes: object,
    consentRequirement = 'UNANIMOUS',
  ) {
    return t.http
      .post(api(`/ekubs/${g.id}/rule-changes`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ changes, reason: 'Members asked for a higher amount', consentRequirement });
  }

  async function consent(
    u: { accessToken: string },
    id: string,
    decision: 'ACCEPT' | 'REJECT',
    hash: string,
  ) {
    return t.http
      .post(api(`/rule-changes/${id}/consent`))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ decision, agreementHash: hash });
  }

  it('unanimous acceptance applies to future rounds only', async () => {
    const { g, members } = await activeGroupWithOpenRound();
    const p = expectStatus(await propose(g, { contributionAmount: '1200.00' }), 201).body;
    expect(p).toMatchObject({
      status: 'OPEN',
      changedFields: ['contributionAmount'],
      tally: { eligible: 3, accepted: 1 },
    });
    expect((await propose(g, { gracePeriodHours: 6 })).body.code).toBe('PROPOSAL_ALREADY_OPEN');
    expect((await consent(members[1]!, p.id, 'ACCEPT', '0'.repeat(64))).body.code).toBe(
      'AGREEMENT_HASH_MISMATCH',
    );
    const hash = p.proposedRules.agreement.hash;
    expectStatus(await consent(members[1]!, p.id, 'ACCEPT', hash), 200);
    expect((await consent(members[1]!, p.id, 'ACCEPT', hash)).body.code).toBe('ALREADY_DECIDED');
    const done = expectStatus(await consent(members[2]!, p.id, 'ACCEPT', hash), 200).body;
    expect(done.status).toBe('APPROVED');

    const r1 = await t.prisma.contributionObligation.findMany({
      where: { groupId: g.id, round: { roundNumber: 1 } },
    });
    expect(r1.every((o) => o.amountDue === 100_000n)).toBe(true);
    const future = await t.prisma.contributionObligation.findMany({
      where: { groupId: g.id, round: { roundNumber: { gt: 1 } } },
    });
    expect(future.every((o) => o.amountDue === 120_000n)).toBe(true);
    const rounds = await t.prisma.round.findMany({
      where: { groupId: g.id },
      orderBy: { roundNumber: 'asc' },
    });
    expect(rounds[0]!.expectedPoolAmount).toBe(300_000n);
    expect(rounds[1]!.expectedPoolAmount).toBe(360_000n);
    const versions = await t.prisma.ekubRuleVersion.findMany({
      where: { groupId: g.id },
      orderBy: { version: 'asc' },
    });
    expect(versions.map((v) => v.status)).toEqual(['SUPERSEDED', 'ACTIVE']);
    expect((await getGroup(t, members[1]!, g.id)).rules).toMatchObject({
      version: 2,
      contribution: { amount: '1200.00' },
    });
  });

  it('one rejection rejects; expiry expires; frozen fields cannot be proposed', async () => {
    const { g, members } = await activeGroupWithOpenRound();
    expect((await propose(g, { maxMembers: 4 })).body.code).toBe('RULE_CHANGE_NOT_ALLOWED');
    expect((await propose(g, { contributionAmount: '1500.00' }, 'SUPERMAJORITY')).status).toBe(400);

    const p = expectStatus(await propose(g, { contributionAmount: '1500.00' }), 201).body;
    const rejected = expectStatus(
      await consent(members[1]!, p.id, 'REJECT', p.proposedRules.agreement.hash),
      200,
    ).body;
    expect(rejected.status).toBe('REJECTED');
    expect((await consent(members[2]!, p.id, 'ACCEPT', p.proposedRules.agreement.hash)).body.code).toBe(
      'PROPOSAL_CLOSED',
    );

    const p2 = expectStatus(await propose(g, { gracePeriodHours: 12 }), 201).body;
    await t.prisma.ruleChangeProposal.update({
      where: { id: p2.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await t.app.get(RuleChangesService).expireDue();
    const expired = await t.http
      .get(api(`/rule-changes/${p2.id}`))
      .set(bearer(members[2]!.accessToken))
      .expect(200);
    expect(expired.body.status).toBe('EXPIRED');
    const versions = await t.prisma.ekubRuleVersion.findMany({
      where: { groupId: g.id },
      orderBy: { version: 'asc' },
    });
    expect(versions.map((v) => v.status)).toEqual(['ACTIVE', 'REJECTED', 'REJECTED']);
    expect(
      await t.prisma.contributionObligation.count({ where: { groupId: g.id, amountDue: 100_000n } }),
    ).toBe(9);
  });
});

// ====================================================================== EKB-10

describe('EKB-10 concurrent last-slot joins', () => {
  it('exactly one of several simultaneous joins takes the last slot', async () => {
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer, { rules: { maxMembers: 2 } });
    await submit(t, g);
    const code = await codeInvite(t, g, 10);
    const racers = await Promise.all([verifiedUser(t), verifiedUser(t), verifiedUser(t), verifiedUser(t)]);
    const results = await Promise.all(racers.map((u) => accept(t, u, { code }, g.hash)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    for (const r of results.filter((x) => x.status !== 201)) expect([409, 422, 404]).toContain(r.status);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'GROUP_FULL')).toBe(true);
    const group = await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } });
    expect(group.memberCount).toBe(2);
    expect(
      await t.prisma.membership.count({
        where: { groupId: g.id, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED'] } },
      }),
    ).toBe(2);
  });
});

// ====================================================================== members and admin

describe('members, roles, announcements and staff actions', () => {
  it('members see standing but not phone numbers; the organizer sees them masked', async () => {
    const { g, members } = await readyGroup(t);
    const asMember = await t.http
      .get(api(`/ekubs/${g.id}/members`))
      .set(bearer(members[1]!.accessToken))
      .expect(200);
    expect(asMember.body.every((m: { phoneMasked: string | null }) => m.phoneMasked === null)).toBe(true);
    const asOrg = await t.http
      .get(api(`/ekubs/${g.id}/members`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(asOrg.body[1].phoneMasked).toMatch(/\*/);
    expect(JSON.stringify(asOrg.body)).not.toContain(members[1]!.phone.e164);

    const target = asOrg.body.find((m: { role: string }) => m.role === 'MEMBER');
    await t.http
      .patch(api(`/ekubs/${g.id}/members/${target.membershipId}`))
      .set(bearer(g.organizer.accessToken))
      .send({ role: 'GROUP_ADMIN' })
      .expect(200);
    const orgRow = asOrg.body.find((m: { role: string }) => m.role === 'ORGANIZER');
    const bad = await t.http
      .patch(api(`/ekubs/${g.id}/members/${orgRow.membershipId}`))
      .set(bearer(g.organizer.accessToken))
      .send({ role: 'MEMBER' })
      .expect(422);
    expect(bad.body.code).toBe('ROLE_CHANGE_NOT_ALLOWED');

    await t.http
      .post(api(`/ekubs/${g.id}/announcements`))
      .set(bearer(members[1]!.accessToken))
      .send({ title: 'Reminder', body: 'Contributions are due Friday.' })
      .expect((r) => expect([201, 403]).toContain(r.status));
    const list = await t.http
      .get(api(`/ekubs/${g.id}/announcements`))
      .set(bearer(members[2]!.accessToken))
      .expect(200);
    expect(Array.isArray(list.body.data)).toBe(true);
  });

  it('staff can suspend and resume an active group and a round (step-up permissions)', async () => {
    const { g } = await readyGroup(t);
    expectStatus(await activate(g), 200);
    const ops = await createStaff(t, 'COMPLIANCE_OFFICER');
    const detail = await t.http
      .get(api(`/admin/groups/${g.id}`))
      .set(bearer(ops.accessToken))
      .expect(200);
    expect(detail.body.members).toHaveLength(3);
    await t.http
      .post(api(`/admin/groups/${g.id}/suspend`))
      .set(bearer(ops.accessToken))
      .send({ reason: 'Fraud report' })
      .expect(204);
    expect((await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } })).status).toBe('SUSPENDED');
    await t.http
      .post(api(`/admin/groups/${g.id}/resume`))
      .set(bearer(ops.accessToken))
      .send({ reason: 'Cleared' })
      .expect(204);

    await t.prisma.round.updateMany({
      where: { groupId: g.id, roundNumber: 1 },
      data: { startsAt: new Date(Date.now() - 1000) },
    });
    await t.app.get(RoundsService).openDueRounds();
    const round = await t.prisma.round.findFirstOrThrow({ where: { groupId: g.id, roundNumber: 1 } });
    await t.http
      .post(api(`/admin/rounds/${round.id}/suspend`))
      .set(bearer(ops.accessToken))
      .send({ reason: 'Dispute open' })
      .expect(204);
    await t.http
      .post(api(`/admin/rounds/${round.id}/resume`))
      .set(bearer(ops.accessToken))
      .send({ reason: 'Resolved' })
      .expect(204);
    expect((await t.prisma.round.findUniqueOrThrow({ where: { id: round.id } })).status).toBe('COLLECTING');
    const actions = await t.prisma.auditLog.findMany({
      where: { groupId: g.id, actorType: 'STAFF' },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'admin.group_suspended',
        'admin.group_resumed',
        'admin.round_suspended',
        'admin.round_resumed',
      ]),
    );
  });

  it('organizer can cancel before activation; members cannot exit after activation', async () => {
    const { g, members } = await readyGroup(t);
    expectStatus(await activate(g), 200);
    const exit = await t.http
      .post(api(`/ekubs/${g.id}/exit`))
      .set(bearer(members[1]!.accessToken))
      .set(idem())
      .expect(422);
    expect(exit.body.code).toBe('EXIT_NOT_PERMITTED_BY_POLICY');
    const cancel = await t.http
      .post(api(`/ekubs/${g.id}/cancel`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({})
      .expect(422);
    expect(cancel.body.code).toBe('GROUP_ALREADY_ACTIVE');

    const other = await readyGroup(t);
    const cancelled = await t.http
      .post(api(`/ekubs/${other.g.id}/cancel`))
      .set(bearer(other.g.organizer.accessToken))
      .set(idem())
      .send({ reason: 'Not enough interest' })
      .expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(await t.prisma.membership.count({ where: { groupId: other.g.id, status: 'EXITED' } })).toBe(3);
  });
});
