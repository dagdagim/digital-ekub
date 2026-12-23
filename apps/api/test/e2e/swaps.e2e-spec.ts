/**
 * Turn swaps: a later turn asks an earlier turn, the earlier member agrees, the organizer (or staff
 * when the organizer is a party or the platform runs the Ekub) approves; the swap is applied to
 * positions and rounds under the group lock and announced to everyone.
 */
import { NotificationEventsProcessor } from '../../src/modules/notifications/workers/notification-events.processor';
import { SwapsService } from '../../src/modules/ekub/application/swaps.service';
import { expectStatus, idem, readyGroup } from '../helpers/ekub';
import { activeGroup, api } from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  RegisteredUser,
  resetRateLimits,
  TestApp,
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

const ask = (u: RegisteredUser, groupId: string, counterpartMembershipId: string) =>
  t.http
    .post(api(`/ekubs/${groupId}/swaps`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ counterpartMembershipId, note: 'I need the money earlier for school fees' });
const respond = (u: RegisteredUser, id: string, accept: boolean) =>
  t.http
    .post(api(`/swaps/${id}/respond`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ accept });
const decide = (u: RegisteredUser, id: string, decision: 'APPROVE' | 'REJECT', note?: string) =>
  t.http
    .post(api(`/swaps/${id}/decision`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ decision, note });

async function membershipOf(groupId: string, u: RegisteredUser) {
  return t.prisma.membership.findFirstOrThrow({ where: { groupId, userId: u.userId } });
}
async function positionOf(groupId: string, u: RegisteredUser) {
  const m = await membershipOf(groupId, u);
  return (
    await t.prisma.payoutPosition.findUniqueOrThrow({
      where: { groupId_membershipId: { groupId, membershipId: m.id } },
    })
  ).position;
}
async function notifyFor(type: string, aggregateId: string) {
  const event = await t.prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId, eventType: type } });
  return t.app.get(NotificationEventsProcessor).handleEvent(type, {
    eventId: event.id,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    payload: event.payload as Record<string, unknown>,
    occurredAt: event.occurredAt.toISOString(),
  });
}

describe('turn swap in a running Ekub, approved by the organizer', () => {
  it('both members agree, the organizer approves, positions and rounds follow, everyone is told', async () => {
    const g = await activeGroup(t, { rules: { maxMembers: 4 } });
    const [organizer, m2, m3, m4] = g.members as [
      RegisteredUser,
      RegisteredUser,
      RegisteredUser,
      RegisteredUser,
    ];
    expect(await positionOf(g.id, m2)).toBe(2);
    expect(await positionOf(g.id, m4)).toBe(4);
    const mm2 = await membershipOf(g.id, m2);
    const mm4 = await membershipOf(g.id, m4);

    // Only a later turn may ask for an earlier one.
    const backwards = await ask(m2, g.id, (await membershipOf(g.id, m3)).id);
    expect(backwards.status).toBe(422);
    expect(backwards.body).toMatchObject({ code: 'SWAP_NOT_ALLOWED', reason: 'ASK_FOR_AN_EARLIER_TURN' });
    // Round 1 is already collecting: that turn can no longer move.
    const tooLate = await ask(m4, g.id, (await membershipOf(g.id, organizer)).id);
    expect(tooLate.status).toBe(422);
    expect(tooLate.body).toMatchObject({
      code: 'SWAP_NOT_ALLOWED',
      reason: 'PAYOUT_STARTED',
      roundNumber: 1,
    });

    const asked = expectStatus(await ask(m4, g.id, mm2.id), 201);
    expect(asked.body).toMatchObject({
      status: 'AWAITING_MEMBER',
      youAre: 'REQUESTER',
      approver: 'ORGANIZER',
      requester: { membershipId: mm4.id, position: 4 },
      counterpart: { membershipId: mm2.id, position: 2 },
    });
    const second = await ask(m3, g.id, mm2.id);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('SWAP_ALREADY_OPEN');

    expect((await decide(organizer, asked.body.id, 'APPROVE')).status).toBe(409); // m2 has not agreed
    expect((await respond(m3, asked.body.id, true)).status).toBe(403); // not their turn to agree
    await notifyFor('group.swap_requested', asked.body.id);
    expect(
      await t.prisma.notification.count({ where: { userId: m2.userId, templateKey: 'SWAP_REQUESTED' } }),
    ).toBeGreaterThan(0);

    const agreed = await respond(m2, asked.body.id, true).then((r) => expectStatus(r, 200));
    expect(agreed.body).toMatchObject({ status: 'AWAITING_APPROVAL', youAre: 'COUNTERPART' });
    await notifyFor('group.swap_agreed', asked.body.id);
    expect(
      await t.prisma.notification.count({
        where: { userId: organizer.userId, templateKey: 'SWAP_NEEDS_APPROVAL' },
      }),
    ).toBeGreaterThan(0);

    expect((await decide(m3, asked.body.id, 'APPROVE')).status).toBe(403); // members cannot approve
    const noReason = await decide(organizer, asked.body.id, 'REJECT');
    expect(noReason.status).toBe(422);
    expect(noReason.body.code).toBe('REJECTION_REASON_REQUIRED');
    const approved = await decide(organizer, asked.body.id, 'APPROVE').then((r) => expectStatus(r, 200));
    expect(approved.body).toMatchObject({ status: 'APPROVED', decidedBy: 'ORGANIZER' });

    expect(await positionOf(g.id, m4)).toBe(2);
    expect(await positionOf(g.id, m2)).toBe(4);
    const rounds = await t.prisma.round.findMany({ where: { groupId: g.id, roundNumber: { in: [2, 4] } } });
    expect(rounds.find((r) => r.roundNumber === 2)!.recipientMembershipId).toBe(mm4.id);
    expect(rounds.find((r) => r.roundNumber === 4)!.recipientMembershipId).toBe(mm2.id);

    const actions = (
      await t.prisma.auditLog.findMany({ where: { resourceId: asked.body.id }, orderBy: { id: 'asc' } })
    ).map((a) => a.action);
    expect(actions).toEqual(['swap.requested', 'swap.agreed', 'swap.approved']);
    await notifyFor('group.swap_approved', asked.body.id);
    expect(
      await t.prisma.notification.count({
        where: { dedupeKey: { startsWith: `group.swap_approved:${asked.body.id}:` }, channel: 'IN_APP' },
      }),
    ).toBe(4); // everyone in the Ekub

    const list = await t.http
      .get(api(`/ekubs/${g.id}/swaps`))
      .set(bearer(m3.accessToken))
      .expect(200);
    expect(list.body[0]).toMatchObject({ id: asked.body.id, status: 'APPROVED', youAre: null });
    // Outsiders cannot see the group's swaps.
    const stranger = (await activeGroup(t)).members[1]!;
    expect((await t.http.get(api(`/ekubs/${g.id}/swaps`)).set(bearer(stranger.accessToken))).status).toBe(
      404,
    );
  });

  it('a declined swap changes nothing and tells the requester', async () => {
    const g = await activeGroup(t, { rules: { maxMembers: 4 } });
    const [, m2, , m4] = g.members as RegisteredUser[];
    const asked = expectStatus(await ask(m4!, g.id, (await membershipOf(g.id, m2!)).id), 201);
    const declined = await respond(m2!, asked.body.id, false).then((r) => expectStatus(r, 200));
    expect(declined.body.status).toBe('DECLINED');
    await notifyFor('group.swap_declined', asked.body.id);
    expect(
      await t.prisma.notification.count({ where: { userId: m4!.userId, templateKey: 'SWAP_NOT_DONE' } }),
    ).toBeGreaterThan(0);
    expect(await positionOf(g.id, m4!)).toBe(4);
  });

  it('an unanswered swap expires', async () => {
    const g = await activeGroup(t, { rules: { maxMembers: 4 } });
    const [, m2, , m4] = g.members as RegisteredUser[];
    const asked = expectStatus(await ask(m4!, g.id, (await membershipOf(g.id, m2!)).id), 201);
    await t.prisma.positionSwap.update({
      where: { id: asked.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await respond(m2!, asked.body.id, true)).status).toBe(409);
    await t.app.get(SwapsService).expireStale();
    expect((await t.prisma.positionSwap.findUniqueOrThrow({ where: { id: asked.body.id } })).status).toBe(
      'EXPIRED',
    );
  });
});

describe('turn swap the organizer is part of, decided by staff', () => {
  it('the organizer cannot approve their own swap; staff with the permission can', async () => {
    const { g, members } = await readyGroup(t);
    const [organizer, , m3] = members as [RegisteredUser, RegisteredUser, RegisteredUser];
    const mo = await membershipOf(g.id, organizer);
    const asked = expectStatus(await ask(m3, g.id, mo.id), 201);
    expect(asked.body.approver).toBe('STAFF');
    await respond(organizer, asked.body.id, true).then((r) => expectStatus(r, 200));
    await notifyFor('group.swap_agreed', asked.body.id);
    expect(
      await t.prisma.notification.count({
        where: { dedupeKey: { startsWith: `group.swap_agreed:${asked.body.id}:` } },
      }),
    ).toBe(0); // staff work a queue

    const own = await decide(organizer, asked.body.id, 'APPROVE');
    expect(own.status).toBe(403);
    expect(own.body.approver).toBe('STAFF');

    const auditor = await createStaff(t, 'AUDITOR');
    const queue = await t.http.get(api('/admin/swaps')).set(bearer(auditor.accessToken)).expect(200);
    expect(queue.body.find((s: { id: string }) => s.id === asked.body.id)).toMatchObject({
      group: { id: g.id },
      approver: 'STAFF',
    });
    const denied = await t.http
      .post(api(`/admin/swaps/${asked.body.id}/decision`))
      .set(bearer(auditor.accessToken))
      .set(idem())
      .send({ decision: 'APPROVE' });
    expect(denied.status).toBe(403);

    const officer = await createStaff(t, 'COMPLIANCE_OFFICER');
    const done = await t.http
      .post(api(`/admin/swaps/${asked.body.id}/decision`))
      .set(bearer(officer.accessToken))
      .set(idem())
      .send({ decision: 'APPROVE', note: 'Both members confirmed by phone' })
      .expect(200);
    expect(done.body).toMatchObject({ status: 'APPROVED', decidedBy: 'STAFF' });
    expect(await positionOf(g.id, m3)).toBe(1);
    expect(await positionOf(g.id, organizer)).toBe(3);
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { resourceId: asked.body.id, action: 'swap.approved' },
    });
    expect(audit).toMatchObject({
      actorType: 'STAFF',
      actorId: officer.userId,
      reason: 'Both members confirmed by phone',
    });
  });
});
