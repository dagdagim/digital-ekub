/**
 * Phase 5 notifications (docs/12 §5, docs/13 NTF): inbox, dedupe, preferences, push and SMS
 * adapters (sinks), token pruning and contribution reminders.
 */
import { randomUUID } from 'node:crypto';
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
