/**
 * The live draw members watch together (seed committed by its SHA-256 before the draw) and the
 * Ekub group chat, with the events the app posts into it.
 */
import { createHash, randomUUID } from 'node:crypto';
import { DrawService } from '../../src/modules/ekub/application/draw.service';
import { NotificationEventsProcessor } from '../../src/modules/notifications/workers/notification-events.processor';
import { expectStatus, idem, readyGroup } from '../helpers/ekub';
import { api } from '../helpers/finance';
import { bearer, createTestApp, registerUser, resetRateLimits, TestApp } from '../helpers/test-app';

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

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

/** Runs the outbox events of a group through the events worker, as the relay would. */
async function relay(groupId: string, eventType: string) {
  const events = await t.prisma.outboxEvent.findMany({
    where: { eventType, payload: { path: ['groupId'], equals: groupId } },
    orderBy: { occurredAt: 'asc' },
  });
  let n = 0;
  for (const e of events) {
    n += await t.app.get(NotificationEventsProcessor).handleEvent(eventType, {
      eventId: e.id,
      aggregateType: e.aggregateType,
      aggregateId: e.aggregateId,
      payload: e.payload as Record<string, unknown>,
      occurredAt: e.occurredAt.toISOString(),
    });
  }
  return n;
}

async function chat(groupId: string, token: string, query = '') {
  return t.http
    .get(api(`/ekubs/${groupId}/chat${query}`))
    .set(bearer(token))
    .expect(200);
}

describe('live draw', () => {
  it('publishes the seed’s SHA-256 first, then holds the draw for everyone at the start', async () => {
    const { g, members } = await readyGroup(t, { rules: { payoutAllocationMethod: 'RANDOM_DRAW' } });
    const member = members[1]!;

    // Only the organizer announces, and not for a moment already gone.
    const byMember = await t.http
      .post(api(`/ekubs/${g.id}/draws/live`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ startsAt: inMinutes(10) });
    expect(byMember.status).toBe(403);
    const tooSoon = await t.http
      .post(api(`/ekubs/${g.id}/draws/live`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ startsAt: new Date(Date.now() + 5_000).toISOString() });
    expect(tooSoon.status).toBe(400);
    expect(tooSoon.body.errors).toEqual([expect.objectContaining({ field: 'startsAt' })]);

    const announced = expectStatus(
      await t.http
        .post(api(`/ekubs/${g.id}/draws/live`))
        .set(bearer(g.organizer.accessToken))
        .set(idem())
        .send({ startsAt: inMinutes(10) }),
      201,
    );
    expect(announced.body).toMatchObject({ status: 'SCHEDULED', draw: null });
    expect(announced.body.commitment).toMatch(/^[0-9a-f]{64}$/);
    expect(announced.body.participants).toHaveLength(members.length);
    expect(JSON.stringify(announced.body)).not.toContain('seed');

    // Members hear when to open the app.
    await relay(g.id, 'ekub.live_draw_announced');
    expect(
      await t.prisma.notification.count({
        where: { userId: member.userId, templateKey: 'LIVE_DRAW_ANNOUNCED' },
      }),
    ).toBeGreaterThan(0);

    // The seed is sealed at rest until the draw.
    const row = await t.prisma.liveDraw.findUniqueOrThrow({ where: { id: announced.body.id } });
    expect(Buffer.from(row.seedSealed).toString('latin1')).not.toMatch(/[0-9a-f]{64}/);

    const twice = await t.http
      .post(api(`/ekubs/${g.id}/draws/live`))
      .set(bearer(g.organizer.accessToken))
      .set(idem())
      .send({ startsAt: inMinutes(20) });
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('LIVE_DRAW_ANNOUNCED');
    const instant = await t.http
      .post(api(`/ekubs/${g.id}/draws`))
      .set(bearer(g.organizer.accessToken))
      .set(idem());
    expect(instant.status).toBe(409);

    const waiting = await t.http
      .get(api(`/ekubs/${g.id}/draws/live`))
      .set(bearer(member.accessToken))
      .expect(200);
    expect(waiting.body.live).toMatchObject({ id: announced.body.id, status: 'SCHEDULED', draw: null });
    expect(Date.parse(waiting.body.serverTime)).toBeGreaterThan(0);

    // The start time comes: the first member to look holds it.
    await t.prisma.liveDraw.update({
      where: { id: announced.body.id },
      data: { startsAt: new Date(Date.now() - 1_000) },
    });
    const look = () =>
      Promise.all(
        [member, members[2]!].map((m) =>
          t.http
            .get(api(`/ekubs/${g.id}/draws/live`))
            .set(bearer(m.accessToken))
            .expect(200),
        ),
      );
    const [a, b] = (await look()) as unknown as [{ body: any }, { body: any }]; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(a.body.live.status).toBe('HELD');
    expect(b.body.live.draw.id).toBe(a.body.live.draw.id);
    const draw = a.body.live.draw;
    expect(sha256(draw.seed)).toBe(announced.body.commitment);
    expect(draw.commitment).toBe(announced.body.commitment);
    expect(Date.parse(a.body.live.revealAt)).toBeGreaterThan(Date.parse(a.body.live.startsAt));
    expect(await t.prisma.payoutDraw.count({ where: { groupId: g.id } })).toBe(1);
    expect(await t.prisma.payoutPosition.count({ where: { groupId: g.id } })).toBe(members.length);

    // The chat carries the announcement and the result; the push does not give the turn away.
    const msgs = (await chat(g.id, member.accessToken)).body.messages;
    const types = msgs
      .filter((m: { kind: string }) => m.kind === 'EVENT')
      .map((m: { event: { type: string } }) => m.event.type);
    expect(types).toEqual(expect.arrayContaining(['LIVE_DRAW_ANNOUNCED', 'DRAW_HELD']));
    await relay(g.id, 'ekub.draw_held');
    expect(
      await t.prisma.notification.count({ where: { userId: member.userId, templateKey: 'LIVE_DRAW_HELD' } }),
    ).toBeGreaterThan(0);
    expect(
      await t.prisma.notification.count({ where: { userId: member.userId, templateKey: 'DRAW_HELD' } }),
    ).toBe(0);
  });

  it('is held by the job tick too, and can be called off before it starts', async () => {
    const { g } = await readyGroup(t, { rules: { payoutAllocationMethod: 'RANDOM_DRAW' } });
    const announce = () =>
      t.http
        .post(api(`/ekubs/${g.id}/draws/live`))
        .set(bearer(g.organizer.accessToken))
        .set(idem())
        .send({ startsAt: inMinutes(30) });
    const first = expectStatus(await announce(), 201);
    const off = await t.http
      .delete(api(`/ekubs/${g.id}/draws/live`))
      .set(bearer(g.organizer.accessToken))
      .expect(200);
    expect(off.body.status).toBe('CANCELLED');
    expect(await t.prisma.liveDraw.findUniqueOrThrow({ where: { id: first.body.id } })).toMatchObject({
      status: 'CANCELLED',
    });

    const second = expectStatus(await announce(), 201);
    await t.prisma.liveDraw.update({
      where: { id: second.body.id },
      data: { startsAt: new Date(Date.now() - 1_000) },
    });
    expect(await t.app.get(DrawService).holdDueLiveDraws()).toBeGreaterThanOrEqual(1);
    const held = await t.prisma.liveDraw.findUniqueOrThrow({ where: { id: second.body.id } });
    expect(held.status).toBe('HELD');
    const draw = await t.prisma.payoutDraw.findUniqueOrThrow({ where: { id: held.drawId! } });
    expect(sha256(draw.seed)).toBe(held.commitment);
  });
});

describe('group chat', () => {
  it('members talk live: send, poll for new, retry safely, remove, read marks', async () => {
    const { g, members } = await readyGroup(t);
    const [, abebe, sara] = members;

    const sent = expectStatus(
      await t.http
        .post(api(`/ekubs/${g.id}/chat`))
        .set(bearer(abebe!.accessToken))
        .send({ body: '  Selam all\u0007!\n\n\n\nSee you Sunday  ', clientId: randomUUID() }),
      201,
    );
    expect(sent.body).toMatchObject({ kind: 'TEXT', mine: true, body: 'Selam all!\n\nSee you Sunday' });
    expect(sent.body.author).toMatchObject({ membershipId: expect.any(String), role: 'MEMBER' });

    // A retried send (same clientId) does not post twice.
    const clientId = randomUUID();
    const once = await t.http
      .post(api(`/ekubs/${g.id}/chat`))
      .set(bearer(sara!.accessToken))
      .send({ body: 'I paid today', clientId })
      .expect(201);
    const again = await t.http
      .post(api(`/ekubs/${g.id}/chat`))
      .set(bearer(sara!.accessToken))
      .send({ body: 'I paid today', clientId })
      .expect(201);
    expect(again.body.id).toBe(once.body.id);

    for (const bad of ['   ', 'x'.repeat(1001)]) {
      const r = await t.http
        .post(api(`/ekubs/${g.id}/chat`))
        .set(bearer(sara!.accessToken))
        .send({ body: bad, clientId: randomUUID() });
      expect(r.status).toBe(400);
    }
    const stranger = await registerUser(t);
    expect(
      (
        await t.http
          .post(api(`/ekubs/${g.id}/chat`))
          .set(bearer(stranger.accessToken))
          .send({ body: 'hi', clientId: randomUUID() })
      ).status,
    ).toBe(404);
    expect((await t.http.get(api(`/ekubs/${g.id}/chat`)).set(bearer(stranger.accessToken))).status).toBe(404);

    // The organizer sees both, oldest first, as unread; polling with `after` returns only what is new.
    const page = (await chat(g.id, g.organizer.accessToken)).body;
    const texts = page.messages.filter((m: { kind: string }) => m.kind === 'TEXT');
    expect(texts.map((m: { body: string }) => m.body)).toEqual([
      'Selam all!\n\nSee you Sunday',
      'I paid today',
    ]);
    expect(texts.every((m: { mine: boolean }) => !m.mine)).toBe(true);
    expect(page.unread).toBeGreaterThanOrEqual(2);
    expect(page.canSend).toBe(true);
    const newest = page.messages[page.messages.length - 1].id;
    expect((await chat(g.id, g.organizer.accessToken, `?after=${newest}`)).body.messages).toEqual([]);
    const later = await t.http
      .post(api(`/ekubs/${g.id}/chat`))
      .set(bearer(abebe!.accessToken))
      .send({ body: 'Who has the next turn?', clientId: randomUUID() })
      .expect(201);
    const polled = (await chat(g.id, g.organizer.accessToken, `?after=${newest}`)).body.messages;
    expect(polled.map((m: { id: string }) => m.id)).toEqual([later.body.id]);

    const read = await t.http
      .post(api(`/ekubs/${g.id}/chat/read`))
      .set(bearer(g.organizer.accessToken))
      .send({ messageId: later.body.id })
      .expect(200);
    expect(read.body).toEqual({ lastReadId: later.body.id, unread: 0 });
    // Never backwards.
    await t.http
      .post(api(`/ekubs/${g.id}/chat/read`))
      .set(bearer(g.organizer.accessToken))
      .send({ messageId: sent.body.id })
      .expect(200)
      .then((r) => expect(r.body.lastReadId).toBe(later.body.id));

    // Members remove their own messages; the organizer removes anyone's.
    expect(
      (await t.http.delete(api(`/ekubs/${g.id}/chat/${sent.body.id}`)).set(bearer(sara!.accessToken))).status,
    ).toBe(403);
    await t.http
      .delete(api(`/ekubs/${g.id}/chat/${sent.body.id}`))
      .set(bearer(abebe!.accessToken))
      .expect(204);
    await t.http
      .delete(api(`/ekubs/${g.id}/chat/${once.body.id}`))
      .set(bearer(g.organizer.accessToken))
      .expect(204);
    const after = (await chat(g.id, sara!.accessToken)).body.messages;
    expect(after.find((m: { id: string }) => m.id === sent.body.id)).toMatchObject({
      deleted: true,
      body: null,
    });
  });

  it('pushes new messages to the others, at most once in five minutes, never as SMS', async () => {
    const { g, members } = await readyGroup(t);
    const [, abebe, sara] = members;
    for (const body of ['First', 'Second']) {
      await t.http
        .post(api(`/ekubs/${g.id}/chat`))
        .set(bearer(abebe!.accessToken))
        .send({ body, clientId: randomUUID() })
        .expect(201);
    }
    await relay(g.id, 'chat.message_posted');
    const rows = await t.prisma.notification.findMany({
      where: { userId: sara!.userId, templateKey: 'CHAT_MESSAGE' },
    });
    expect(rows.map((r) => r.channel)).toEqual(['PUSH']);
    expect(rows[0]!.variables).toMatchObject({ preview: 'First' });
    expect(
      await t.prisma.notification.count({ where: { userId: abebe!.userId, templateKey: 'CHAT_MESSAGE' } }),
    ).toBe(0);
  });

  it('posts what happens in the Ekub: members joining, once per event', async () => {
    const { g, members } = await readyGroup(t);
    await relay(g.id, 'membership.confirmed');
    await relay(g.id, 'membership.confirmed');
    const events = (await chat(g.id, members[1]!.accessToken)).body.messages.filter(
      (m: { event: { type: string } | null }) => m.event?.type === 'MEMBER_JOINED',
    );
    const confirmed = await t.prisma.outboxEvent.count({
      where: { eventType: 'membership.confirmed', payload: { path: ['groupId'], equals: g.id } },
    });
    expect(confirmed).toBeGreaterThan(0);
    expect(events).toHaveLength(confirmed);
    expect(events[0]).toMatchObject({ kind: 'EVENT', author: null, mine: false });
    expect(events[0].event.displayName).toEqual(expect.any(String));
  });
});
