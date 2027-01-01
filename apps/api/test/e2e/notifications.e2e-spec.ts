/**
 * Phase 5 notifications (docs/12 §5, docs/13 NTF): inbox, dedupe, preferences, push and SMS
 * adapters (sinks), token pruning and contribution reminders.
 */
import { createHash, randomUUID } from 'node:crypto';
import { NotificationEventsProcessor } from '../../src/modules/notifications/workers/notification-events.processor';
import { expectStatus, idem, readyGroup } from '../helpers/ekub';
import { ReminderPlanner } from '../../src/modules/notifications/application/reminder-planner';
import { NotificationsService } from '../../src/modules/notifications/application/notifications.service';
import { pushSinkKey } from '../../src/modules/notifications/infrastructure/push-sender';
import { activeGroup, api, obligationOf } from '../helpers/finance';
import {
  bearer,
  createTestApp,
  registerUser,
  RegisteredUser,
  resetRateLimits,
  sinkMessages,
  TestApp,
  waitFor,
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

const notifications = () => t.app.get(NotificationsService);
const confirmed = (u: RegisteredUser, dedupeKey = `test:${randomUUID()}`) =>
  notifications().notify({
    userId: u.userId,
    template: 'PAYMENT_CONFIRMED',
    vars: () => ({ groupName: 'Merkato Ekub', amount: '1,000.00 ETB' }),
    dedupeKey,
  });
const roundOpened = (u: RegisteredUser) =>
  notifications().notify({
    userId: u.userId,
    template: 'ROUND_OPENED',
    vars: () => ({
      groupName: 'Merkato Ekub',
      roundNumber: '2',
      amount: '500.00 ETB',
      dueDate: '20 Dec 2026',
    }),
    dedupeKey: `test:${randomUUID()}`,
  });

async function setToken(u: RegisteredUser, token: string) {
  await t.http
    .put(api('/devices/current/push-token'))
    .set(bearer(u.accessToken))
    .send({ fcmToken: token })
    .expect(204);
}

describe('NTF inbox, dedupe and delivery', () => {
  it('stores the inbox row, delivers SMS and push, and never duplicates a semantic key', async () => {
    const u = await registerUser(t);
    const token = `tok-${randomUUID()}`;
    await setToken(u, token);
    // Start from an empty unread count (sign-up may have produced security notices).
    await t.http.post(api('/notifications/read-all')).set(bearer(u.accessToken)).expect(204);
    const key = `test:${randomUUID()}`;
    expect(await confirmed(u, key)).toBe(3); // IN_APP + PUSH + SMS
    expect(await confirmed(u, key)).toBe(0);
    expect(await t.prisma.notification.count({ where: { dedupeKey: key } })).toBe(3);

    const sms = await waitFor(async () =>
      (await sinkMessages(t, u.phone.e164)).find((m) => m.body.includes('1,000.00 ETB')),
    );
    expect(sms.body).toContain('Merkato Ekub');
    const push = await waitFor(async () => {
      const items = await t.redis.lrange(pushSinkKey(token), 0, -1);
      return items.length ? items.map((i) => JSON.parse(i) as { title: string; body: string }) : null;
    });
    expect(push[0]!.title).toBe('መዋጮ ተረጋግጧል'); // Amharic is the default locale
    await waitFor(async () =>
      (await t.prisma.notification.count({ where: { dedupeKey: key, status: 'SENT' } })) === 3 ? true : null,
    );

    const inbox = await t.http.get(api('/notifications')).set(bearer(u.accessToken)).expect(200);
    expect(inbox.body.unreadCount).toBe(1);
    expect(inbox.body.data[0]).toMatchObject({
      templateKey: 'PAYMENT_CONFIRMED',
      category: 'PAYMENT',
      readAt: null,
    });
    expect(inbox.body.data[0].body).toContain('1,000.00 ETB');
    expect(inbox.body.data[0].body).toContain('Merkato Ekub');

    await t.http
      .post(api(`/notifications/${inbox.body.data[0].id}/read`))
      .set(bearer(u.accessToken))
      .expect(204);
    await roundOpened(u);
    const after = await t.http
      .get(api('/notifications?unreadOnly=true'))
      .set(bearer(u.accessToken))
      .expect(200);
    expect(after.body.unreadCount).toBe(1);
    expect(after.body.data.map((n: { templateKey: string }) => n.templateKey)).toEqual(['ROUND_OPENED']);
    await t.http.post(api('/notifications/read-all')).set(bearer(u.accessToken)).expect(204);
    expect((await t.http.get(api('/notifications')).set(bearer(u.accessToken))).body.unreadCount).toBe(0);
  });

  it('keeps every inbox private to its owner', async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    await confirmed(a);
    const row = await t.prisma.notification.findFirstOrThrow({
      where: { userId: a.userId, channel: 'IN_APP' },
    });
    await t.http
      .post(api(`/notifications/${row.id}/read`))
      .set(bearer(b.accessToken))
      .expect(404);
    const bInbox = (await t.http.get(api('/notifications')).set(bearer(b.accessToken))).body.data;
    expect(bInbox.map((n: { id: string }) => n.id)).not.toContain(row.id);
  });

  it('prunes a push token the provider reports as unregistered', async () => {
    const u = await registerUser(t);
    await setToken(u, `unregistered-${randomUUID()}`);
    await roundOpened(u);
    await waitFor(async () => {
      const d = await t.prisma.device.findFirstOrThrow({ where: { userId: u.userId } });
      return d.fcmToken === null ? d : null;
    });
  });

  it('moves a push token to the device that registers it last', async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    const token = `tok-${randomUUID()}`;
    await setToken(a, token);
    await setToken(b, token);
    expect(await t.prisma.device.count({ where: { fcmToken: token } })).toBe(1);
    expect((await t.prisma.device.findFirstOrThrow({ where: { fcmToken: token } })).userId).toBe(b.userId);
  });
});

describe('NTF preferences', () => {
  it('lets users mute optional channels but never mandatory ones', async () => {
    const u = await registerUser(t);
    const prefs = await t.http
      .get(api('/users/me/notification-preferences'))
      .set(bearer(u.accessToken))
      .expect(200);
    const find = (c: string, ch: string) =>
      prefs.body.data.find(
        (p: { category: string; channel: string }) => p.category === c && p.channel === ch,
      );
    expect(find('PAYMENT', 'SMS')).toMatchObject({ enabled: true, locked: true });
    expect(find('SECURITY', 'PUSH')).toMatchObject({ locked: true });
    expect(find('MARKETING', 'SMS')).toMatchObject({ enabled: false, locked: false });

    const locked = await t.http
      .put(api('/users/me/notification-preferences'))
      .set(bearer(u.accessToken))
      .send({ items: [{ category: 'PAYMENT', channel: 'SMS', enabled: false }] })
      .expect(422);
    expect(locked.body.code).toBe('NOTIFICATION_PREFERENCE_LOCKED');

    await t.http
      .put(api('/users/me/notification-preferences'))
      .set(bearer(u.accessToken))
      .send({ items: [{ category: 'ROUND', channel: 'PUSH', enabled: false }] })
      .expect(200);
    await setToken(u, `tok-${randomUUID()}`);
    await roundOpened(u);
    expect(
      await t.prisma.notification.count({
        where: { userId: u.userId, channel: 'PUSH', status: { in: ['PENDING', 'SENT'] } },
      }),
    ).toBe(0);
    // The inbox copy is never muted.
    expect(
      await t.prisma.notification.count({
        where: { userId: u.userId, channel: 'IN_APP', templateKey: 'ROUND_OPENED' },
      }),
    ).toBe(1);
  });
});

describe('NTF contribution reminders', () => {
  it('sends the latest due reminder once per obligation and offset', async () => {
    const g = await activeGroup(t);
    const member = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, member);
    await t.prisma.contributionObligation.update({
      where: { id: ob.id },
      data: { dueAt: new Date(Date.now() + 20 * 3600_000) },
    });
    const planner = t.app.get(ReminderPlanner);
    await planner.planContributionReminders();
    await planner.planContributionReminders();
    const rows = await t.prisma.notification.findMany({ where: { dedupeKey: `reminder:${ob.id}:T-24h` } });
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.channel)).size).toBe(rows.length);
    expect(
      rows.every((r) => r.userId === member.userId && r.templateKey === 'CONTRIBUTION_REMINDER_24H'),
    ).toBe(true);
    expect(await t.prisma.notification.count({ where: { dedupeKey: `reminder:${ob.id}:T-48h` } })).toBe(0);
  });
});

describe('NTF Ekub ending soon', () => {
  it('tells every active member once when the last turn is paid within a week, not before', async () => {
    const g = await activeGroup(t);
    const planner = t.app.get(ReminderPlanner);
    const rows = () =>
      t.prisma.notification.findMany({ where: { templateKey: 'EKUB_ENDING_SOON', dedupeKey: { in: keys } } });
    const memberships = await t.prisma.membership.findMany({ where: { groupId: g.id, status: 'ACTIVE' } });
    const keys = memberships.map((m) => `ekub-ending:${m.id}`);
    expect(memberships).toHaveLength(g.members.length);

    // An earlier turn inside the week does not count: only the last one ends the Ekub.
    await t.prisma.round.update({
      where: { id: g.roundId },
      data: { scheduledPayoutAt: new Date(Date.now() + 2 * 86_400_000) },
    });
    await planner.planEndingReminders();
    expect(await rows()).toHaveLength(0);

    const last = await t.prisma.round.findFirstOrThrow({
      where: { groupId: g.id },
      orderBy: { roundNumber: 'desc' },
    });
    await t.prisma.round.update({
      where: { id: last.id },
      data: { scheduledPayoutAt: new Date(Date.now() + 10 * 86_400_000) },
    });
    await planner.planEndingReminders();
    expect(await rows()).toHaveLength(0); // more than a week away

    await t.prisma.round.update({
      where: { id: last.id },
      data: { scheduledPayoutAt: new Date(Date.now() + 3 * 86_400_000) },
    });
    await planner.planEndingReminders();
    await planner.planEndingReminders();
    const sent = await rows();
    // One row per member and channel (push + inbox), never twice.
    expect(new Set(sent.map((r) => r.userId))).toEqual(new Set(g.members.map((m) => m.userId)));
    expect(new Set(sent.map((r) => `${r.dedupeKey}:${r.channel}`)).size).toBe(sent.length);
    expect(sent.every((r) => r.channel === 'PUSH' || r.channel === 'IN_APP')).toBe(true);
  });
});

describe('NTF reminders for members with weak internet', () => {
  it('the day-before reminder goes by SMS as well as push and inbox', async () => {
    const g = await activeGroup(t);
    const ob = await obligationOf(t, g.roundId, g.members[1]!);
    await t.prisma.contributionObligation.update({
      where: { id: ob.id },
      data: { dueAt: new Date(Date.now() + 20 * 3600_000) },
    });
    await t.app.get(ReminderPlanner).planContributionReminders();
    const channels = (
      await t.prisma.notification.findMany({ where: { dedupeKey: `reminder:${ob.id}:T-24h` } })
    ).map((r) => r.channel);
    expect(channels).toEqual(expect.arrayContaining(['SMS', 'PUSH', 'IN_APP']));
  });

  it('a late contribution gets one reminder a day, by SMS too, until it is paid', async () => {
    const g = await activeGroup(t);
    const member = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, member);
    await t.prisma.contributionObligation.update({
      where: { id: ob.id },
      data: {
        status: 'OVERDUE',
        dueAt: new Date(Date.now() - 2 * 86_400_000 - 3600_000),
        graceEndsAt: new Date(Date.now() - 86_400_000),
      },
    });
    const planner = t.app.get(ReminderPlanner);
    await planner.planOverdueReminders();
    await planner.planOverdueReminders();
    const rows = await t.prisma.notification.findMany({ where: { dedupeKey: `overdue-daily:${ob.id}:D2` } });
    expect(rows.map((r) => r.channel).sort()).toEqual(['IN_APP', 'PUSH', 'SMS']);
    expect(
      rows.every((r) => r.userId === member.userId && r.templateKey === 'OBLIGATION_STILL_OVERDUE'),
    ).toBe(true);
    const sms = await waitFor(async () =>
      (await sinkMessages(t, member.phone.e164)).find((m) => m.body.includes('2 ቀን ዘግይቷል')),
    );
    expect(sms.body).toContain('ETB');

    // Paid: no more reminders.
    await t.prisma.contributionObligation.update({ where: { id: ob.id }, data: { status: 'SETTLED' } });
    await t.prisma.contributionObligation.update({
      where: { id: ob.id },
      data: { dueAt: new Date(Date.now() - 3 * 86_400_000 - 3600_000) },
    });
    await planner.planOverdueReminders();
    expect(await t.prisma.notification.count({ where: { dedupeKey: `overdue-daily:${ob.id}:D3` } })).toBe(0);
  });

  it('a rejected payment tells the payer why', async () => {
    const g = await activeGroup(t);
    const member = g.members[1]!;
    const ob = await obligationOf(t, g.roundId, member);
    const rec = await t.http
      .post(api(`/contributions/${ob.id}/off-platform`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({
        providerCode: 'TELEBIRR',
        amount: '1000.00',
        externalReference: `TB${Date.now()}`,
        paidAt: new Date().toISOString(),
      });
    expectStatus(rec, 201);
    let who: RegisteredUser | undefined;
    for (const m of g.members) {
      const pending = await t.http
        .get(api('/contribution-records/pending-attestation'))
        .set(bearer(m.accessToken))
        .expect(200);
      if (pending.body.some((p: { id: string }) => p.id === rec.body.id)) who = m;
    }
    if (!who) throw new Error('nobody is asked to confirm the payment');
    await t.http
      .post(api(`/contribution-records/${rec.body.id}/attest`))
      .set(bearer(who.accessToken))
      .set(idem())
      .send({ decision: 'DENY', reason: 'Wrong amount on the receipt' })
      .expect(200);
    const event = await t.prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: rec.body.id, eventType: 'contribution.denied' },
    });
    await t.app.get(NotificationEventsProcessor).handleEvent('contribution.denied', {
      eventId: event.id,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload as Record<string, unknown>,
      occurredAt: event.occurredAt.toISOString(),
    });
    const inbox = await t.prisma.notification.findFirstOrThrow({
      where: { userId: member.userId, templateKey: 'CONTRIBUTION_DENIED', channel: 'IN_APP' },
    });
    expect(inbox.variables).toMatchObject({ reason: 'Wrong amount on the receipt' });
  });
});

describe('NTF transparent draw', () => {
  it('every member can recompute the draw and hears their own turn', async () => {
    const { g, members } = await readyGroup(t, { rules: { payoutAllocationMethod: 'RANDOM_DRAW' } });
    const before = await t.http
      .get(api(`/ekubs/${g.id}/draws`))
      .set(bearer(members[1]!.accessToken))
      .expect(200);
    expect(before.body).toMatchObject({ method: 'RANDOM_DRAW', canDraw: false, draws: [] });
    expect(
      (
        await t.http
          .post(api(`/ekubs/${g.id}/draws`))
          .set(bearer(members[1]!.accessToken))
          .set(idem())
      ).status,
    ).toBe(403);
    const held = expectStatus(
      await t.http
        .post(api(`/ekubs/${g.id}/draws`))
        .set(bearer(g.organizer.accessToken))
        .set(idem()),
      201,
    );
    expect(held.body.seed).toMatch(/^[0-9a-f]{64}$/);
    // Anyone can recompute: lowest SHA-256("<seed>:<membershipId>") takes the earliest turn.
    const recomputed = [...held.body.result]
      .map((r: { membershipId: string }) => ({
        id: r.membershipId,
        ticket: createHash('sha256').update(`${held.body.seed}:${r.membershipId}`).digest('hex'),
      }))
      .sort((a, b) => (a.ticket < b.ticket ? -1 : 1))
      .map((r, i) => [r.id, held.body.positions[i]]);
    expect(
      held.body.result
        .map((r: { membershipId: string; position: number }) => [r.membershipId, r.position])
        .sort(),
    ).toEqual(recomputed.sort());
    const again = await t.http
      .post(api(`/ekubs/${g.id}/draws`))
      .set(bearer(g.organizer.accessToken))
      .set(idem());
    expect(again.status).toBe(422);
    expect(again.body).toMatchObject({ code: 'DRAW_NOT_READY', reason: 'ALREADY_DRAWN' });
    const seen = await t.http
      .get(api(`/ekubs/${g.id}/draws`))
      .set(bearer(members[2]!.accessToken))
      .expect(200);
    expect(seen.body.draws[0]).toMatchObject({ id: held.body.id, seed: held.body.seed });
    expect(await t.prisma.auditLog.count({ where: { action: 'ekub.draw_held', resourceId: g.id } })).toBe(1);

    const event = await t.prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: g.id, eventType: 'ekub.draw_held' },
    });
    // The app's own sender may already have delivered these (a second send is deduplicated), so
    // check that every member has the message rather than how many this call sent.
    await t.app.get(NotificationEventsProcessor).handleEvent('ekub.draw_held', {
      eventId: event.id,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload as Record<string, unknown>,
      occurredAt: event.occurredAt.toISOString(),
    });
    for (const m of members) {
      const row = await t.prisma.notification.findFirstOrThrow({
        where: { userId: m.userId, templateKey: 'DRAW_HELD', channel: 'IN_APP' },
      });
      const membership = await t.prisma.membership.findFirstOrThrow({
        where: { groupId: g.id, userId: m.userId },
      });
      const pos = held.body.result.find(
        (r: { membershipId: string }) => r.membershipId === membership.id,
      ).position;
      expect(row.variables).toMatchObject({ position: String(pos) });
    }
  });
});
