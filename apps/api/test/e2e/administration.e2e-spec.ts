/**
 * Phase 5 back office and organizer views (docs/05 §14–15): user administration with PII
 * unmasking and suspension, role grants under maker-checker, runtime configuration with
 * approvals for sensitive keys, audit search, CSV reports, and the organizer dashboard.
 */
import { OBJECT_STORAGE, ObjectStorage } from '../../src/modules/files/infrastructure/object-storage';
import { SystemFlags } from '../../src/modules/ledger/application/system-flags';
import { dropPaidPlan, expectStatus, idem } from '../helpers/ekub';
import { activeGroup, api } from '../helpers/finance';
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
let auditor: StaffUser;
let adminA: StaffUser;
let adminB: StaffUser;
let approver: StaffUser;

beforeAll(async () => {
  t = await createTestApp();
  support = await createStaff(t, 'SUPPORT_AGENT');
  compliance = await createStaff(t, 'COMPLIANCE_OFFICER');
  auditor = await createStaff(t, 'AUDITOR');
  adminA = await createStaff(t, 'SUPER_ADMIN');
  adminB = await createStaff(t, 'SUPER_ADMIN');
  approver = await createStaff(t, 'FINANCE_APPROVER');
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const as = (s: StaffUser | RegisteredUser) => bearer(s.accessToken);
const decide = (s: StaffUser, id: string, decision: 'APPROVE' | 'REJECT' = 'APPROVE') =>
  t.http
    .post(api(`/admin/approval-requests/${id}/decide`))
    .set(as(s))
    .set(idem())
    .send({ decision, note: 'Checked' });

describe('ADM users', () => {
  it('masks personal data unless the caller may and does ask, and audits every unmasking', async () => {
    const u = await registerUser(t);
    const found = await t.http
      .get(api(`/admin/users?phone=${u.phone.national}`))
      .set(as(support))
      .expect(200);
    expect(found.body.data).toHaveLength(1);
    // The middle digits are hidden (checked by shape: they can repeat in the visible last four).
    expect(found.body.data[0].phoneMasked).toBe(`${u.phone.e164.slice(0, 5)}****${u.phone.e164.slice(-4)}`);
    expect(JSON.stringify(found.body)).not.toContain(u.phone.e164);

    const masked = await t.http
      .get(api(`/admin/users/${u.userId}`))
      .set(as(support))
      .expect(200);
    expect(masked.body.pii).toBeNull();
    await t.http
      .get(api(`/admin/users/${u.userId}?unmask=true`))
      .set(as(support))
      .expect(403);
    const full = await t.http
      .get(api(`/admin/users/${u.userId}?unmask=true`))
      .set(as(compliance))
      .expect(200);
    expect(full.body.pii.phoneE164).toBe(u.phone.e164);
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'user.pii_viewed', resourceId: u.userId, actorId: compliance.userId },
      }),
    ).toBe(1);
  });

  it('suspension revokes sessions at once; reinstatement restores access to sign in', async () => {
    const u = await registerUser(t);
    await t.http.get(api('/users/me')).set(as(u)).expect(200);
    const suspended = await t.http
      .post(api(`/admin/users/${u.userId}/suspend`))
      .set(as(support))
      .send({ reasonCode: 'FRAUD_SUSPECTED', note: 'Reported by two members' })
      .expect(200);
    expect(suspended.body.status).toBe('SUSPENDED');
    expect(suspended.body.activeSessions).toBe(0);
    await t.http.get(api('/users/me')).set(as(u)).expect(401);
    await t.http
      .post(api(`/admin/users/${u.userId}/suspend`))
      .set(as(support))
      .send({ reasonCode: 'FRAUD_SUSPECTED' })
      .expect(409);
    await t.http
      .post(api(`/admin/users/${support.userId}/suspend`))
      .set(as(support))
      .send({ reasonCode: 'SELF' })
      .expect(409);

    const back = await t.http
      .post(api(`/admin/users/${u.userId}/reinstate`))
      .set(as(support))
      .send({ reasonCode: 'CLEARED' })
      .expect(200);
    expect(back.body.status).toBe('ACTIVE');
    expect(
      await t.prisma.auditLog.count({
        where: { resourceId: u.userId, action: { in: ['user.suspended', 'user.reinstated'] } },
      }),
    ).toBe(2);
  });
});

describe('ADM role grants (maker-checker)', () => {
  it('grants a staff role only after a second admin approves', async () => {
    const target = await createStaff(t, 'AUDITOR');
    await t.http.get(api('/admin/disputes')).set(as(target)).expect(200); // auditor may read disputes
    await t.http
      .post(api(`/admin/disputes/00000000-0000-7000-8000-000000000000/assign`))
      .set(as(target))
      .send({})
      .expect(403);

    const req = await t.http
      .post(api(`/admin/users/${target.userId}/roles`))
      .set(as(adminA))
      .set(idem())
      .send({ roleKey: 'SUPPORT_AGENT', action: 'GRANT', reason: 'Joining the support rota' })
      .expect(202);
    expect(
      await t.prisma.userRole.count({ where: { userId: target.userId, role: { key: 'SUPPORT_AGENT' } } }),
    ).toBe(0);

    const own = await decide(adminA, req.body.approvalRequestId);
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('MAKER_CHECKER_VIOLATION');
    await decide(approver, req.body.approvalRequestId).expect(403); // lacks roles:approve
    const ok = await decide(adminB, req.body.approvalRequestId).expect(200);
    expect(ok.body.status).toBe('EXECUTED');
    // Effective at the next request (the permission cache is invalidated).
    await t.http
      .post(api(`/admin/disputes/00000000-0000-7000-8000-000000000000/assign`))
      .set(as(target))
      .send({})
      .expect(404);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'user.role_granted', resourceId: target.userId } }),
    ).toBe(1);
  });

  it('refuses invalid role changes', async () => {
    const customer = await registerUser(t);
    const staffRoleOnCustomer = await t.http
      .post(api(`/admin/users/${customer.userId}/roles`))
      .set(as(adminA))
      .set(idem())
      .send({ roleKey: 'SUPER_ADMIN', action: 'GRANT', reason: 'Should never work' })
      .expect(422);
    expect(staffRoleOnCustomer.body.code).toBe('ROLE_GRANT_INVALID');
    await t.http
      .post(api(`/admin/users/${adminA.userId}/roles`))
      .set(as(adminA))
      .set(idem())
      .send({ roleKey: 'AUDITOR', action: 'GRANT', reason: 'Granting myself a role' })
      .expect(422);
    await t.http
      .post(api(`/admin/users/${adminB.userId}/roles`))
      .set(as(adminA))
      .set(idem())
      .send({ roleKey: 'AUDITOR', action: 'REVOKE', reason: 'Not held, nothing to revoke' })
      .expect(422);
  });
});

describe('ADM runtime configuration', () => {
  it('applies plain keys at once with optimistic concurrency', async () => {
    const list = await t.http.get(api('/admin/config')).set(as(auditor)).expect(200);
    const banner = list.body.data.find((c: { key: string }) => c.key === 'support.banner');
    const value = { active: true, en: 'Maintenance on Sunday 02:00', am: 'እሁድ ጥገና' };
    const applied = await t.http
      .put(api('/admin/config/support.banner'))
      .set(as(adminA))
      .send({ value, reason: 'Announce maintenance window', expectedVersion: banner.version })
      .expect(200);
    expect(applied.body).toMatchObject({ status: 'APPLIED', version: banner.version + 1 });
    const stale = await t.http
      .put(api('/admin/config/support.banner'))
      .set(as(adminA))
      .send({ value, reason: 'Stale write attempt', expectedVersion: banner.version })
      .expect(412);
    expect(stale.body.code).toBe('CONFIG_VERSION_CONFLICT');
    const bad = await t.http
      .put(api('/admin/config/support.banner'))
      .set(as(adminA))
      .send({ value: { active: 'yes' }, reason: 'Invalid value' })
      .expect(422);
    expect(bad.body.code).toBe('CONFIG_VALUE_INVALID');
    await t.http
      .put(api('/admin/config/no.such.key'))
      .set(as(adminA))
      .send({ value: 1, reason: 'Unknown key' })
      .expect(404);
    await t.http
      .put(api('/admin/config/support.banner'))
      .set(as(auditor))
      .send({ value, reason: 'Read only' })
      .expect(403);
  });

  it('pauses payouts immediately but resumes them only with a second approver', async () => {
    const flags = t.app.get(SystemFlags);
    const paused = await t.http
      .put(api('/admin/config/payouts.paused'))
      .set(as(adminA))
      .send({ value: { paused: true, reason: 'Provider incident' }, reason: 'Provider incident' })
      .expect(200);
    expect(paused.body.status).toBe('APPLIED');
    expect((await flags.payoutsPaused()).paused).toBe(true);

    const resume = await t.http
      .put(api('/admin/config/payouts.paused'))
      .set(as(adminA))
      .send({ value: { paused: false }, reason: 'Provider recovered' })
      .expect(200);
    expect(resume.body.status).toBe('PENDING_APPROVAL');
    expect((await flags.payoutsPaused()).paused).toBe(true);
    const twice = await t.http
      .put(api('/admin/config/payouts.paused'))
      .set(as(adminB))
      .send({ value: { paused: false }, reason: 'Second request' })
      .expect(409);
    expect(twice.body.code).toBe('CONFIG_CHANGE_PENDING');

    await decide(approver, resume.body.approvalRequestId).expect(200);
    expect((await flags.payoutsPaused()).paused).toBe(false);
    const changes = await t.prisma.auditLog.findMany({
      where: { action: 'config.changed', resourceId: 'payouts.paused' },
      orderBy: { id: 'asc' },
    });
    expect(changes.map((c) => c.actorId)).toEqual([adminA.userId, approver.userId]);
  });
});

describe('ADM audit search and reports', () => {
  it('searches the audit log by action family with cursor pages', async () => {
    for (const en of ['First notice', 'Second notice']) {
      await t.http
        .put(api('/admin/config/support.banner'))
        .set(as(adminA))
        .send({ value: { active: false, en, am: '' }, reason: 'Audit search fixture' })
        .expect(200);
    }
    const first = await t.http
      .get(api('/admin/audit-logs?action=config.&limit=1'))
      .set(as(auditor))
      .expect(200);
    expect(first.body.data).toHaveLength(1);
    expect(first.body.data[0].action).toMatch(/^config\./);
    expect(first.body.page.nextCursor).toMatch(/^\d+$/);
    const second = await t.http
      .get(api(`/admin/audit-logs?action=config.&limit=1&cursor=${first.body.page.nextCursor}`))
      .set(as(auditor))
      .expect(200);
    expect(BigInt(second.body.data[0].id)).toBeLessThan(BigInt(first.body.data[0].id));
    await t.http.get(api('/admin/audit-logs')).set(as(support)).expect(403);
  });

  it('exports a CSV report to the requester only, through a short-lived link', async () => {
    const from = new Date(Date.now() - 86_400_000).toISOString();
    const to = new Date(Date.now() + 60_000).toISOString();
    const res = await t.http
      .post(api('/admin/reports'))
      .set(as(auditor))
      .send({ type: 'AUDIT_LOG', from, to })
      .expect(202);
    expect(res.body.status).toBe('QUEUED');
    const ready = await waitFor(async () => {
      const r = await t.http
        .get(api(`/admin/reports/${res.body.id}`))
        .set(as(auditor))
        .expect(200);
      return r.body.status === 'READY' ? r.body : null;
    }, 20_000);
    expect(ready.downloadUrl).toBeTruthy();
    expect(ready.rowCount).toBeGreaterThan(0);
    await t.http
      .get(api(`/admin/reports/${res.body.id}`))
      .set(as(compliance))
      .expect(404);

    const job = await t.prisma.reportJob.findUniqueOrThrow({
      where: { id: res.body.id },
      include: { file: true },
    });
    const csv = (
      await t.app.get<ObjectStorage>(OBJECT_STORAGE).read('private', job.file!.objectKey, 10_000_000)
    ).toString('utf8');
    expect(csv.startsWith('\uFEFFid,occurred_at,actor_type')).toBe(true);
    expect(
      await t.prisma.auditLog.count({
        where: { resourceId: res.body.id, action: { startsWith: 'report.' } },
      }),
    ).toBe(2);

    const tooLong = await t.http
      .post(api('/admin/reports'))
      .set(as(auditor))
      .send({ type: 'TRANSACTIONS', from: '2025-01-01T00:00:00Z', to: '2026-12-01T00:00:00Z' })
      .expect(400);
    expect(tooLong.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('ORG organizer dashboard and reports', () => {
  it('shows the organizer their groups, outstanding contributions and activity, and nobody else', async () => {
    const g = await activeGroup(t);
    const dash = await t.http.get(api('/organizer/dashboard')).set(as(g.organizer)).expect(200);
    const mine = dash.body.groups.find((x: { id: string }) => x.id === g.id);
    expect(mine).toMatchObject({ myRole: 'ORGANIZER', status: 'ACTIVE' });
    expect(mine.currentRound).toMatchObject({ roundNumber: 1, status: 'COLLECTING', totalObligations: 3 });
    expect(mine.outstanding.count).toBe(3);

    const out = await t.http
      .get(api(`/organizer/ekubs/${g.id}/outstanding`))
      .set(as(g.organizer))
      .expect(200);
    expect(out.body.data).toHaveLength(3);
    expect(out.body.data[0]).toMatchObject({
      roundNumber: 1,
      status: 'DUE',
      paid: { amount: '0.00', currency: 'ETB' },
    });
    await t.http
      .get(api(`/organizer/ekubs/${g.id}/outstanding`))
      .set(as(g.members[1]!))
      .expect(404);

    const activity = await t.http
      .get(api(`/organizer/ekubs/${g.id}/activity?limit=50`))
      .set(as(g.organizer))
      .expect(200);
    expect(activity.body.data.length).toBeGreaterThan(0);
    expect(activity.body.data.every((a: { actorType: string }) => a.actorType !== 'STAFF')).toBe(true);
    expect(JSON.stringify(activity.body)).not.toContain('"reason"');
  });

  it('generates organizer reports only on a plan that includes them', async () => {
    const g = await activeGroup(t);
    const free = await t.http
      .post(api(`/organizer/ekubs/${g.id}/reports`))
      .set(as(g.organizer))
      .send({ type: 'MEMBER_STANDING' })
      .expect(403);
    expect(free.body.code).toBe('PLAN_ENTITLEMENT_REQUIRED');

    const plan = await t.prisma.subscriptionPlan.upsert({
      where: { code_version: { code: 'TEST_REPORTS', version: 1 } },
      create: {
        code: 'TEST_REPORTS',
        version: 1,
        name: 'Reports (test)',
        tier: 'PREMIUM',
        billingInterval: 'MONTHLY',
        price: 20_000n,
        limits: {
          maxActiveGroups: 5,
          reports: ['MEMBER_STANDING', 'ROUND_SUMMARY', 'CONTRIBUTION_STATEMENT'],
        },
      },
      update: {},
    });
    await dropPaidPlan(t, g.organizer.userId);
    const now = new Date();
    await t.prisma.subscription.create({
      data: {
        userId: g.organizer.userId,
        planId: plan.id,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000),
      },
    });
    await t.http
      .post(api(`/organizer/ekubs/${g.id}/reports`))
      .set(as(g.members[1]!))
      .send({ type: 'MEMBER_STANDING' })
      .expect(404);
    const res = expectStatus(
      await t.http
        .post(api(`/organizer/ekubs/${g.id}/reports`))
        .set(as(g.organizer))
        .send({ type: 'MEMBER_STANDING' }),
      202,
    );
    const ready = await waitFor(async () => {
      const r = await t.http
        .get(api(`/organizer/reports/${res.body.id}`))
        .set(as(g.organizer))
        .expect(200);
      return r.body.status === 'READY' ? r.body : null;
    }, 20_000);
    expect(ready.rowCount).toBe(3);
    expect(ready.downloadUrl).toBeTruthy();
    await t.http
      .get(api(`/organizer/reports/${res.body.id}`))
      .set(as(g.members[1]!))
      .expect(404);
  });
});
