import { NotificationEventsProcessor } from '../../src/modules/notifications/workers/notification-events.processor';
import { createGroup, expectStatus, getGroup, idem, rulesInput, verifiedUser } from '../helpers/ekub';
import { activeGroup, api, obligationOf } from '../helpers/finance';
import { bearer, createTestApp, RegisteredUser, resetRateLimits, TestApp } from '../helpers/test-app';

/**
 * Goal Ekub: a group can name what members save for (organizer), each member can set their own
 * goal, and every member sees how much is saved and how much is left.
 */
describe('Goal Ekub', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(() => resetRateLimits(t));

  it('the organizer names the goal; members see it, with saved and left', async () => {
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer, {
      goal: { name: '  School fees for September ', amount: '30000.00' },
    });
    expect(g.body.goal).toEqual({
      name: 'School fees for September',
      amount: { amount: '30000.00', currency: 'ETB' },
      payoutCoversGoal: expect.any(Boolean),
    });
    const view = await getGroup(t, organizer, g.id);
    expect(view.myGoalProgress).toEqual({
      name: 'School fees for September',
      source: 'GROUP',
      target: { amount: '30000.00', currency: 'ETB' },
      saved: { amount: '0.00', currency: 'ETB' },
      left: { amount: '30000.00', currency: 'ETB' },
      percent: 0,
      reached: false,
    });
    expect(view.allowedActions).toEqual(expect.arrayContaining(['SET_MY_GOAL', 'EDIT_GOAL']));

    // Changing and removing the goal is an audited edit (If-Match like any group edit).
    const edited = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(organizer.accessToken))
      .set('If-Match', view.etag)
      .send({ goal: { name: 'A wedding', amount: '50000.00' } })
      .expect(200);
    expect(edited.body.goal.name).toBe('A wedding');
    const cleared = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(organizer.accessToken))
      .set('If-Match', edited.body.etag)
      .send({ goal: null })
      .expect(200);
    expect(cleared.body.goal).toBeNull();
    expect(cleared.body.myGoalProgress).toBeNull();
    const audit = await t.prisma.auditLog.findMany({ where: { resourceId: g.id, action: 'ekub.updated' } });
    expect(audit.map((a) => (a.changes as { fields: string[] }).fields)).toEqual(
      expect.arrayContaining([['goal'], ['goal']]),
    );
  });

  it('My goals: every Ekub with its goal, what is left, payments to go and whether it gets there', async () => {
    const g = await activeGroup(t, { rules: { contributionAmount: '1000.00' } });
    const member = g.members[1]!;
    const empty = await t.http.get(api('/users/me/goals')).set(bearer(member.accessToken)).expect(200);
    expect(empty.body.total).toBeNull();
    expect(empty.body.items).toEqual([
      expect.objectContaining({
        groupId: g.id,
        canSetGoal: true,
        goal: null,
        paymentsToGoal: null,
        onTrack: null,
      }),
    ]);

    await t.http
      .put(api(`/ekubs/${g.id}/members/me/goal`))
      .set(bearer(member.accessToken))
      .send({ name: 'For a car', amount: '3500.00' })
      .expect(200);
    await payAndConfirm(g, member);

    const res = await t.http.get(api('/users/me/goals')).set(bearer(member.accessToken)).expect(200);
    const rounds = (await t.prisma.ekubRuleVersion.findFirstOrThrow({ where: { groupId: g.id } }))
      .numberOfRounds;
    expect(res.body.items[0]).toMatchObject({
      groupId: g.id,
      contribution: { amount: '1000.00' },
      goal: { name: 'For a car', saved: { amount: '1000.00' }, left: { amount: '2500.00' }, percent: 28 },
      paymentsToGoal: 3,
      paymentsLeftInEkub: rounds - 1,
      onTrack: 3 <= rounds - 1,
    });
    expect(res.body.total).toEqual({
      goals: 1,
      reached: 0,
      target: { amount: '3500.00', currency: 'ETB' },
      saved: { amount: '1000.00', currency: 'ETB' },
      left: { amount: '2500.00', currency: 'ETB' },
      percent: 28,
    });

    // The payment was posted in the Ekub's chat.
    const chat = await t.http
      .get(api(`/ekubs/${g.id}/chat`))
      .set(bearer(g.members[0]!.accessToken))
      .expect(200);
    expect(chat.body.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'EVENT',
          event: expect.objectContaining({ type: 'PAYMENT_CONFIRMED', roundNumber: 1, late: false }),
        }),
      ]),
    );
  });

  it('refuses a zero or absurd target and a goal without a name', async () => {
    const organizer = await verifiedUser(t);
    for (const goal of [
      { name: 'Nothing', amount: '0.00' },
      { name: 'Too much', amount: '10000000.01' },
      { name: 'x', amount: '100.00' },
      { name: 'Bad amount', amount: '100' },
    ]) {
      const res = await t.http.post(api('/ekubs')).set(bearer(organizer.accessToken)).set(idem()).send({
        name: 'Goal check',
        visibility: 'PRIVATE',
        operatingMode: 'TRACKING',
        rules: rulesInput(),
        goal,
      });
      expect(res.status).toBe(400);
    }
  });

  it('a member sets their own goal, sees progress against it, and is told when it is reached', async () => {
    const g = await activeGroup(t, { rules: { contributionAmount: '1000.00' } });
    const member = g.members[1]!;

    // Only the organizer edits the group's goal.
    const view = await getGroup(t, member, g.id);
    expect(view.allowedActions).toContain('SET_MY_GOAL');
    expect(view.allowedActions).not.toContain('EDIT_GOAL');
    const refused = await t.http
      .patch(api(`/ekubs/${g.id}`))
      .set(bearer(member.accessToken))
      .set('If-Match', view.etag)
      .send({ goal: { name: 'Mine now', amount: '10.00' } });
    expect([403, 404]).toContain(refused.status);

    const mine = await t.http
      .put(api(`/ekubs/${g.id}/members/me/goal`))
      .set(bearer(member.accessToken))
      .send({ name: 'A sheep for the holiday', amount: '1000.00' })
      .expect(200);
    expect(mine.body).toMatchObject({
      source: 'MINE',
      percent: 0,
      left: { amount: '1000.00' },
      reached: false,
    });

    await payAndConfirm(g, member);

    const after = await getGroup(t, member, g.id);
    expect(after.myGoalProgress).toMatchObject({
      name: 'A sheep for the holiday',
      source: 'MINE',
      saved: { amount: '1000.00' },
      left: { amount: '0.00' },
      percent: 100,
      reached: true,
    });
    const told = await t.prisma.notification.findMany({
      where: { userId: member.userId, templateKey: 'GOAL_REACHED', channel: 'IN_APP' },
    });
    expect(told).toHaveLength(1);
    expect(told[0]!.variables).toMatchObject({ goalName: 'A sheep for the holiday' });

    // Clearing it falls back to the group (no group goal here: no progress shown).
    await t.http
      .delete(api(`/ekubs/${g.id}/members/me/goal`))
      .set(bearer(member.accessToken))
      .expect(204);
    expect((await getGroup(t, member, g.id)).myGoalProgress).toBeNull();
    const audit = await t.prisma.auditLog.findMany({
      where: { action: { in: ['membership.goal_set', 'membership.goal_cleared'] }, actorId: member.userId },
    });
    expect(audit.map((a) => a.action).sort()).toEqual(['membership.goal_cleared', 'membership.goal_set']);
  });

  /** The member records a Telebirr payment; another member confirms it (tracking mode). */
  async function payAndConfirm(g: { roundId: string; members: RegisteredUser[] }, member: RegisteredUser) {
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
    let confirmed = false;
    for (const m of g.members) {
      const pending = await t.http
        .get(api('/contribution-records/pending-attestation'))
        .set(bearer(m.accessToken))
        .expect(200);
      if (!pending.body.some((p: { id: string }) => p.id === rec.body.id)) continue;
      await t.http
        .post(api(`/contribution-records/${rec.body.id}/attest`))
        .set(bearer(m.accessToken))
        .set(idem())
        .send({ decision: 'CONFIRM' })
        .expect(200);
      confirmed = true;
      break;
    }
    if (!confirmed) throw new Error('nobody was asked to confirm the payment');
    const event = await t.prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: rec.body.id, eventType: 'contribution.confirmed' },
    });
    // Run the notification step now rather than waiting for the worker's relay.
    for (let i = 0; i < 2; i++) {
      await t.app.get(NotificationEventsProcessor).handleEvent('contribution.confirmed', {
        eventId: event.id,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload as Record<string, unknown>,
        occurredAt: event.occurredAt.toISOString(),
      });
    }
  }
});
