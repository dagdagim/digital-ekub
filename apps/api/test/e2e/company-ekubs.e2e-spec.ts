/**
 * Company-run public Ekubs: one admin creates, a second publishes; staff decide applicants with
 * their KYC level and trust, and start the Ekub once it is full and everyone has confirmed.
 */
import { DiscoveryService } from '../../src/modules/ekub/application/discovery.service';
import {
  confirm,
  createGroup,
  expectStatus,
  idem,
  publicOrganizer,
  rulesInput,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import { api, COMPANY_ACCOUNT_ENV } from '../helpers/finance';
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
let compliance: StaffUser;
let approver: StaffUser;

const as = (s: StaffUser) => ({ ...bearer(s.accessToken), ...idem() });

beforeAll(async () => {
  t = await createTestApp(COMPANY_ACCOUNT_ENV);
  admin = await createStaff(t, 'SUPER_ADMIN');
  compliance = await createStaff(t, 'COMPLIANCE_OFFICER');
  approver = await createStaff(t, 'FINANCE_APPROVER');
  const acc = expectStatus(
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
  expectStatus(
    await t.http
      .post(api(`/admin/approval-requests/${acc.body.approvalRequestId}/decide`))
      .set(as(approver))
      .send({ decision: 'APPROVE', note: 'Checked' }),
    200,
  );
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const apply = (u: RegisteredUser, groupId: string, hash: string) =>
  t.http
    .post(api(`/ekubs/${groupId}/applications`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ agreementHash: hash });

describe('public Ekubs paid to the company account, custody off', () => {
  it('a verified organizer can open one; Ekubs where the app collects stay refused', async () => {
    const org = await publicOrganizer(t);
    const me = await t.http.get(api('/users/me')).set(bearer(org.accessToken)).expect(200);
    expect(me.body.capabilities).toMatchObject({
      canCreatePublicEkub: true,
      companyEkubs: true,
      collectedEkubs: false,
    });
    const g = await createGroup(t, org, { visibility: 'PUBLIC' });
    expect(g.body).toMatchObject({
      visibility: 'PUBLIC',
      operatingMode: 'TRACKING',
      rules: { contributionCollector: 'COMPANY' },
    });
    const collected = await t.http
      .post(api('/ekubs'))
      .set(bearer(org.accessToken))
      .set(idem())
      .send({
        name: 'App collects',
        visibility: 'PUBLIC',
        operatingMode: 'PROVIDER_COLLECTED',
        rules: rulesInput({ contributionCollector: 'PLATFORM' }),
      })
      .expect(422);
    expect(collected.body.code).toBe('OPERATING_MODE_NOT_AVAILABLE');
  });
});

describe('company-run public Ekubs', () => {
  it('created by one admin, published by another, applicants decided by staff, started by staff', async () => {
    const created = expectStatus(
      await t.http
        .post(api('/admin/company-ekubs'))
        .set(as(admin))
        .send({
          name: 'Digital Ekub monthly 3',
          description: 'Run by Digital Ekub',
          rules: rulesInput({ maxMembers: 3, payoutAllocationMethod: 'RANDOM_DRAW', paymentsPerRound: 4 }),
          // Staff open goal Ekubs too.
          goal: { name: 'School fees for September', amount: '12000.00' },
        }),
      201,
    );
    const id = created.body.id as string;
    expect(created.body.goal).toMatchObject({ name: 'School fees for September' });
    expect(created.body.rules.paymentsPerRound).toBe(4);
    expect(created.body).toMatchObject({
      status: 'DRAFT',
      visibility: 'PUBLIC',
      managedByPlatform: true,
      members: [],
      rules: {
        contributionCollector: 'COMPANY',
        requiresJoinApproval: true,
        payoutAllocationMethod: 'PREDETERMINED_ROTATION',
      },
    });
    const hash = created.body.rules.agreement.hash as string;

    // Not listed, and the creator cannot publish their own Ekub.
    const self = await t.http.post(api(`/admin/company-ekubs/${id}/publish`)).set(as(admin));
    expect(self.status).toBe(403);
    expect(self.body.code).toBe('MAKER_CHECKER_VIOLATION');
    const published = expectStatus(
      await t.http.post(api(`/admin/company-ekubs/${id}/publish`)).set(as(compliance)),
      200,
    );
    expect(published.body).toMatchObject({ status: 'RECRUITING', verificationStatus: 'VERIFIED' });
    const twice = await t.http.post(api(`/admin/company-ekubs/${id}/publish`)).set(as(compliance));
    expect(twice.status).toBe(422);
    expect(twice.body.code).toBe('INVALID_GROUP_STATE');
    await t.app.get(DiscoveryService).refresh();
    const browser = await verifiedUser(t);
    const list = await t.http
      .get(api('/discovery/ekubs?limit=100&sort=-createdAt'))
      .set(bearer(browser.accessToken))
      .expect(200);
    expect(list.body.data.map((d: { id: string }) => d.id)).toContain(id);
    // Listed as run by Digital Ekub, never under the staff member's name, with its goal.
    const listed = list.body.data.find((d: { id: string }) => d.id === id);
    expect(listed).toMatchObject({
      runByDigitalEkub: true,
      organizer: { displayName: 'Digital Ekub' },
      paymentsPerRound: 4,
      payoutPerRound: { amount: '12000.00' },
      goal: { name: 'School fees for September' },
    });

    // Four apply; staff see KYC and trust, reject one with a reason, approve three in order.
    const people = [
      await verifiedUser(t),
      await verifiedUser(t),
      await verifiedUser(t),
      await verifiedUser(t),
    ];
    const apps = [];
    for (const u of people) apps.push(expectStatus(await apply(u, id, hash), 201).body.id as string);
    const queue = await t.http
      .get(api(`/admin/company-ekubs/${id}/applications`))
      .set(bearer(compliance.accessToken))
      .expect(200);
    expect(queue.body.data).toHaveLength(4);
    expect(queue.body.data[0].applicant).toMatchObject({
      kycLevel: 'L1_BASIC',
      trust: { level: 'NEW', trustedPayer: false },
    });
    // The staff queue across every company-run Ekub shows the same people, with their Ekub.
    const all = await t.http
      .get(api('/admin/company-ekubs/applications'))
      .query({ status: 'SUBMITTED', limit: 100 })
      .set(bearer(compliance.accessToken))
      .expect(200);
    const mine = all.body.data.filter((a: { groupId: string }) => a.groupId === id);
    expect(mine.map((a: { id: string }) => a.id).sort()).toEqual([...apps].sort());
    expect(mine[0]).toMatchObject({ groupId: id, groupName: expect.any(String) });
    const rejected = expectStatus(
      await t.http
        .post(api(`/admin/company-ekubs/applications/${apps[1]}/reject`))
        .set(as(compliance))
        .send({ reasonCode: 'LOW_TRUST', note: 'Missed payments elsewhere' }),
      200,
    );
    expect(rejected.body.status).toBe('REJECTED');
    for (const a of [apps[0], apps[2], apps[3]]) {
      expectStatus(
        await t.http.post(api(`/admin/company-ekubs/applications/${a}/approve`)).set(as(compliance)),
        200,
      );
    }
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'application.approved', resourceId: apps[0] },
    });
    expect(audit).toMatchObject({ actorType: 'STAFF', actorId: compliance.userId });

    // Not started until everyone has confirmed; then staff start it.
    const early = await t.http.post(api(`/admin/company-ekubs/${id}/activate`)).set(as(compliance));
    expect(early.status).toBe(422);
    expect(early.body.code).toBe('ACTIVATION_PRECONDITION_FAILED');
    for (const u of [people[0]!, people[2]!, people[3]!]) expectStatus(await confirm(t, u, id, hash), 200);
    const started = expectStatus(
      await t.http.post(api(`/admin/company-ekubs/${id}/activate`)).set(as(compliance)),
      200,
    );
    expect(started.body.status).toBe('ACTIVE');
    const byUser = new Map(
      started.body.members.map((m: { userId: string; position: number }) => [m.userId, m.position]),
    );
    expect([people[0], people[2], people[3]].map((u) => byUser.get(u!.userId))).toEqual([1, 2, 3]);
    expect(byUser.has(admin.userId)).toBe(false);
    expect(await t.prisma.round.count({ where: { groupId: id } })).toBe(3);
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'ekub.activated', resourceId: id, actorType: 'STAFF' },
      }),
    ).toBe(1);
  });

  it('staff cannot decide applicants or start an organizer-run Ekub', async () => {
    const org = await publicOrganizer(t);
    const g = await createGroup(t, org, {
      visibility: 'PUBLIC',
      rules: { maxMembers: 3, requiresJoinApproval: true },
    });
    await submit(t, g);
    await t.http
      .post(api(`/admin/groups/${g.id}/verify`))
      .set(bearer(compliance.accessToken))
      .send({})
      .expect(204);
    const u = await verifiedUser(t);
    const app = expectStatus(await apply(u, g.id, g.hash), 201);
    const queue = await t.http
      .get(api('/admin/company-ekubs/applications'))
      .query({ limit: 100 })
      .set(bearer(compliance.accessToken))
      .expect(200);
    expect(queue.body.data.some((a: { id: string }) => a.id === app.body.id)).toBe(false);
    expect(
      (await t.http.get(api(`/admin/company-ekubs/${g.id}/applications`)).set(bearer(compliance.accessToken)))
        .status,
    ).toBe(404);
    expect(
      (await t.http.post(api(`/admin/company-ekubs/applications/${app.body.id}/approve`)).set(as(compliance)))
        .status,
    ).toBe(404);
    expect((await t.http.post(api(`/admin/company-ekubs/${g.id}/activate`)).set(as(compliance))).status).toBe(
      404,
    );
    expect((await t.http.post(api(`/admin/company-ekubs/${g.id}/publish`)).set(as(compliance))).status).toBe(
      404,
    );
    const auditor = await createStaff(t, 'AUDITOR');
    expect((await t.http.post(api('/admin/company-ekubs')).set(as(auditor)).send({})).status).toBe(403);
  });
});
