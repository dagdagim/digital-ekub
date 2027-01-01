import { InjectQueue, Processor } from '@nestjs/bullmq';
import { ChatEvents } from '../../ekub/application/chat-events';
import { displayNameOf } from '../../ekub/application/group-access';
import { effectiveGoal } from '../../ekub/domain/goal';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { GracefulWorkerHost } from '../../../common/queue/graceful-worker-host';
import { Queues } from '../../../common/queue/queues';
import { NotificationsService } from '../application/notifications.service';
import { ReminderPlanner } from '../application/reminder-planner';
import type { TemplateKey } from '../domain/catalog';
import { formatAmount, formatDate } from '../domain/schedule';
import { SecurityAlertHandler, SecurityAlertPayload } from './security-alert.handler';

export interface OutboxJob {
  eventId: string;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  occurredAt: string;
}

const LIVE_MEMBER = ['CONFIRMED', 'ACTIVE'] as const;

const SECURITY_TEMPLATES: Record<string, TemplateKey> = {
  SECURITY_NEW_DEVICE: 'SECURITY_NEW_DEVICE',
  SECURITY_ACCOUNT_LOCKED: 'SECURITY_ACCOUNT_LOCKED',
  SECURITY_PIN_CHANGED: 'SECURITY_PIN_CHANGED',
  SECURITY_SESSION_REUSE: 'SECURITY_SESSION_REUSE',
  SECURITY_PHONE_CHANGED: 'SECURITY_PHONE_CHANGED',
  SECURITY_PAYOUT_ACCOUNT_ADDED: 'SECURITY_PAYOUT_ACCOUNT_ADDED',
};

const GROUP_STATUS_TEMPLATES: Record<string, TemplateKey> = {
  'group.active': 'GROUP_ACTIVATED',
  'group.suspended': 'GROUP_SUSPENDED',
  'group.completed': 'GROUP_COMPLETED',
  'group.cancelled': 'GROUP_CANCELLED',
};

const PAYOUT_TEMPLATES: Record<string, { template: TemplateKey; recipient: boolean; organizer: boolean }> = {
  'payout.requested': { template: 'PAYOUT_REQUESTED', recipient: true, organizer: false },
  'payout.awaiting_recipient_confirmation': {
    template: 'PAYOUT_CONFIRM_RECEIPT',
    recipient: true,
    organizer: false,
  },
  'payout.submitted': { template: 'PAYOUT_SENT', recipient: true, organizer: false },
  'payout.confirmed': { template: 'PAYOUT_CONFIRMED', recipient: true, organizer: true },
  'payout.failed': { template: 'PAYOUT_FAILED', recipient: true, organizer: true },
  'payout.rejected': { template: 'PAYOUT_REJECTED', recipient: true, organizer: true },
  'payout.needs_review': { template: 'PAYOUT_UNDER_REVIEW', recipient: true, organizer: true },
};

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/**
 * The `notifications` queue (docs/12 §3): maps outbox events to recipients and templates
 * (docs/12 §5.2) and runs the reminder planner and dispatch sweep. Events without a mapping are
 * ignored. Dedupe keys derive from the event id, so a replayed event never notifies twice.
 */
@Processor(Queues.NOTIFICATIONS, { concurrency: 20 })
export class NotificationEventsProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('NotificationEvents');

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly reminders: ReminderPlanner,
    private readonly security: SecurityAlertHandler,
    private readonly chatEvents: ChatEvents,
    @InjectQueue(Queues.NOTIFICATIONS) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'reminder-planner',
      { every: 15 * 60_000 },
      { name: 'reminder-planner' },
    );
    await this.queue.upsertJobScheduler('dispatch-sweep', { every: 60_000 }, { name: 'dispatch-sweep' });
    await this.queue.upsertJobScheduler(
      'subscription-expiring',
      { every: 60 * 60_000 },
      { name: 'subscription-expiring' },
    );
  }

  async process(job: Job<OutboxJob>): Promise<unknown> {
    switch (job.name) {
      case 'reminder-planner':
        return {
          reminders: await this.reminders.planContributionReminders(),
          overdue: await this.reminders.planOverdueReminders(),
          ending: await this.reminders.planEndingReminders(),
        };
      case 'dispatch-sweep':
        return { requeued: await this.notifications.sweepDue() };
      case 'subscription-expiring':
        return { reminders: await this.reminders.planSubscriptionReminders() };
      default:
        return { notified: await this.handleEvent(job.name, job.data) };
    }
  }

  /** Public for tests: maps one outbox event to notifications. */
  async handleEvent(type: string, e: OutboxJob): Promise<number> {
    const p = e.payload ?? {};
    // The same events become messages in the Ekub's group chat.
    await this.chatEvents.fromOutbox(type, e);
    if (type === 'chat.message_posted') return this.chatMessage(e);
    if (type === 'ekub.live_draw_announced') return this.liveDrawAnnounced(e);
    if (type === 'security.alert') {
      await this.security.handle(e.eventId, p as unknown as SecurityAlertPayload);
      const template = SECURITY_TEMPLATES[str(p.template) ?? ''];
      // An alert to the old number during a phone change is SMS-only.
      if (!template || p.toPhone) return 0;
      return this.notifications.notify({
        userId: str(p.userId)!,
        template,
        dedupeKey: `security:${e.eventId}`,
      });
    }
    if (type.startsWith('kyc.')) {
      const template = (
        {
          'kyc.approved': 'KYC_APPROVED',
          'kyc.rejected': 'KYC_REJECTED',
          'kyc.info_requested': 'KYC_INFO_REQUESTED',
        } as Record<string, TemplateKey>
      )[type];
      if (!template || !str(p.userId)) return 0;
      return this.notifications.notify({ userId: str(p.userId)!, template, dedupeKey: `kyc:${e.eventId}` });
    }
    if (type.startsWith('membership.')) return this.membership(type, e);
    if (type.startsWith('group.')) return this.group(type, e);
    if (type === 'round.opened') return this.roundOpened(e, 1);
    if (type === 'round.payment_opened') return this.roundOpened(e, Number(e.payload.installmentNumber) || 1);
    if (type === 'round.payout_pending') return this.roundReadyForPayout(e);
    if (type === 'ekub.draw_held') return this.drawHeld(e);
    if (type.startsWith('contribution.')) return this.contribution(type, e);
    if (type === 'obligation.overdue' || type === 'obligation.defaulted') return this.obligation(type, e);
    if (type.startsWith('payout.')) return this.payout(type, e);
    if (type === 'refund.completed') return this.refund(e);
    if (type.startsWith('subscription.')) return this.subscription(type, e);
    if (type.startsWith('dispute.')) return this.dispute(type, e);
    if (type === 'featured.activated') return this.featured(e);
    if (type === 'manual_payment.rejected') return this.transferRejected(e);
    if (type === 'agreement.signed') return this.agreementSigned(e);
    if (type === 'referral.rewarded') return this.referralRewarded(e);
    return 0;
  }

  // ---------------------------------------------------------------- handlers

  private async membership(type: string, e: OutboxJob): Promise<number> {
    const p = e.payload;
    const groupId = str(p.groupId);
    if (!groupId) return 0;
    const groupName = await this.groupName(groupId);
    const vars = () => ({ groupName });
    const userId = str(p.applicantId) ?? str(p.userId);
    switch (type) {
      case 'membership.applied': {
        let n = await this.notifications.notifyMany(await this.organizers(groupId), (uid) => ({
          userId: uid,
          template: 'APPLICATION_RECEIVED',
          vars,
          dedupeKey: `app-received:${e.eventId}:${uid}`,
        }));
        if (p.waitlisted === true && userId) {
          n += await this.notifications.notify({
            userId,
            template: 'APPLICATION_WAITLISTED',
            vars,
            dedupeKey: `app-waitlisted:${e.eventId}`,
          });
        }
        return n;
      }
      case 'membership.approved':
        return userId
          ? this.notifications.notify({
              userId,
              template: 'APPLICATION_APPROVED',
              vars,
              dedupeKey: `app:${e.eventId}`,
            })
          : 0;
      case 'membership.rejected':
        return userId
          ? this.notifications.notify({
              userId,
              template: 'APPLICATION_REJECTED',
              vars,
              dedupeKey: `app:${e.eventId}`,
            })
          : 0;
      case 'membership.waitlist_offered':
        return userId
          ? this.notifications.notify({
              userId,
              template: 'WAITLIST_OFFER',
              vars,
              dedupeKey: `waitlist:${e.eventId}`,
            })
          : 0;
      default:
        return 0;
    }
  }

  private async group(type: string, e: OutboxJob): Promise<number> {
    const p = e.payload;
    if (type.startsWith('group.swap_')) return this.swap(type, e);
    if (type === 'group.rule_change_proposed' || type === 'group.rule_change_applied') {
      const proposal = await this.prisma.ruleChangeProposal.findUnique({
        where: { id: str(p.proposalId) ?? '' },
        select: { groupId: true, proposedById: true },
      });
      if (!proposal) return 0;
      const groupName = await this.groupName(proposal.groupId);
      const members = await this.members(proposal.groupId);
      const template: TemplateKey =
        type === 'group.rule_change_proposed' ? 'RULE_CHANGE_PROPOSED' : 'RULE_CHANGE_APPLIED';
      return this.notifications.notifyMany(
        members.filter((m) => type !== 'group.rule_change_proposed' || m !== proposal.proposedById),
        (uid) => ({
          userId: uid,
          template,
          vars: () => ({ groupName }),
          dedupeKey: `${type}:${e.eventId}:${uid}`,
        }),
      );
    }
    const groupId = str(p.groupId) ?? e.aggregateId;
    if (type === 'group.announcement_posted') {
      const a = await this.prisma.announcement.findUnique({
        where: { id: str(p.announcementId) ?? '' },
        select: { authorId: true },
      });
      const groupName = await this.groupName(groupId);
      return this.notifications.notifyMany(
        (await this.members(groupId)).filter((m) => m !== a?.authorId),
        (uid) => ({
          userId: uid,
          template: 'ANNOUNCEMENT_POSTED',
          vars: () => ({ groupName }),
          dedupeKey: `announcement:${e.eventId}:${uid}`,
        }),
      );
    }
    const template = GROUP_STATUS_TEMPLATES[type];
    if (!template) return 0;
    const groupName = await this.groupName(groupId);
    const audience =
      type === 'group.cancelled'
        ? await this.memberships(groupId, [
            'PENDING_CONFIRMATION',
            'CONFIRMED',
            'ACTIVE',
            'EXITED',
            'REMOVED',
          ])
        : await this.memberships(groupId, ['CONFIRMED', 'ACTIVE', 'SUSPENDED', 'COMPLETED']);
    return this.notifications.notifyMany(audience, (uid) => ({
      userId: uid,
      template,
      vars: () => ({ groupName }),
      dedupeKey: `${type}:${e.eventId}:${uid}`,
    }));
  }

  /** A round, or one of its later payments, is open: each member hears what to pay and by when. */
  private async roundOpened(e: OutboxJob, installment: number): Promise<number> {
    const round = await this.prisma.round.findUnique({
      where: { id: e.aggregateId },
      include: {
        group: { select: { name: true } },
        obligations: {
          where: { installmentNumber: installment },
          select: { amountDue: true, dueAt: true, membership: { select: { userId: true } } },
        },
      },
    });
    if (!round) return 0;
    let n = 0;
    for (const o of round.obligations) {
      n += await this.notifications.notify({
        userId: o.membership.userId,
        template: 'ROUND_OPENED',
        vars: (locale) => ({
          groupName: round.group.name,
          roundNumber: String(round.roundNumber),
          amount: formatAmount(o.amountDue),
          dueDate: formatDate(o.dueAt, locale),
        }),
        dedupeKey:
          installment === 1
            ? `round-opened:${round.id}:${o.membership.userId}`
            : `round-payment-opened:${round.id}:${installment}:${o.membership.userId}`,
      });
    }
    return n;
  }

  /**
   * Everyone paid and every payment is confirmed: the organizer, who holds the pot when the
   * organizer collects, hands it over now. (Members paying the recipient directly need no handover;
   * company-held pots are paid out by staff from their queue.)
   */
  private async roundReadyForPayout(e: OutboxJob): Promise<number> {
    const round = await this.prisma.round.findUnique({
      where: { id: e.aggregateId },
      include: {
        group: { select: { name: true, organizerId: true } },
        ruleVersion: { select: { contributionCollector: true } },
        recipient: { select: { userId: true, user: { select: { profile: true } } } },
      },
    });
    if (!round || round.ruleVersion.contributionCollector !== 'ORGANIZER' || !round.recipient) return 0;
    const confirmed = await this.prisma.contribution.aggregate({
      where: { status: 'CONFIRMED', obligation: { roundId: round.id } },
      _sum: { amount: true },
    });
    const recipientName =
      round.recipient.userId === round.group.organizerId ? null : displayNameOf(round.recipient.user.profile);
    // The organizer is this round's recipient: the pot is already theirs, nothing to hand over.
    if (!recipientName) return 0;
    return this.notifications.notify({
      userId: round.group.organizerId,
      template: 'ROUND_READY_FOR_PAYOUT',
      vars: () => ({
        groupName: round.group.name,
        roundNumber: String(round.roundNumber),
        amount: formatAmount(confirmed._sum.amount ?? 0n),
        recipientName,
      }),
      dedupeKey: `round-ready:${round.id}`,
    });
  }

  private async swap(type: string, e: OutboxJob): Promise<number> {
    const s = await this.prisma.positionSwap.findUnique({
      where: { id: str(e.payload.swapId) ?? e.aggregateId },
      include: { group: { select: { name: true, organizerId: true, managedByPlatform: true } } },
    });
    if (!s) return 0;
    const people = await this.prisma.membership.findMany({
      where: { id: { in: [s.requesterMembershipId, s.counterpartMembershipId] } },
      select: { id: true, userId: true },
    });
    const userOf = (id: string) => people.find((m) => m.id === id)?.userId;
    const requester = userOf(s.requesterMembershipId);
    const counterpart = userOf(s.counterpartMembershipId);
    const groupName = s.group.name;
    const once = (userId: string | undefined, template: TemplateKey, vars: Record<string, string>) =>
      userId
        ? this.notifications.notify({
            userId,
            template,
            vars: () => vars,
            dedupeKey: `${type}:${s.id}:${userId}`,
          })
        : Promise.resolve(0);
    switch (type) {
      case 'group.swap_requested':
        return once(counterpart, 'SWAP_REQUESTED', {
          groupName,
          fromPosition: String(s.counterpartPosition),
          toPosition: String(s.requesterPosition),
        });
      case 'group.swap_agreed': {
        // Staff decide platform-run Ekubs and swaps the organizer is part of: they work a queue.
        const organizerIsParty = [requester, counterpart].includes(s.group.organizerId);
        if (s.group.managedByPlatform || organizerIsParty) return 0;
        return once(s.group.organizerId, 'SWAP_NEEDS_APPROVAL', { groupName });
      }
      case 'group.swap_approved':
        return this.notifications.notifyMany(await this.members(s.groupId), (uid) => ({
          userId: uid,
          template: 'SWAP_APPROVED',
          vars: () => ({
            groupName,
            firstPosition: String(s.counterpartPosition),
            secondPosition: String(s.requesterPosition),
          }),
          dedupeKey: `${type}:${s.id}:${uid}`,
        }));
      case 'group.swap_declined':
      case 'group.swap_rejected':
        return once(requester, 'SWAP_NOT_DONE', { groupName });
      default:
        return 0;
    }
  }

  /** Each member hears their own turn; the full result and seed are on the group's draw page. */
  /**
   * New chat message: a push to the other members, at most one per member and chat every five
   * minutes, so a busy chat does not buzz all day. Push only: never an SMS, never the inbox.
   */
  private async chatMessage(e: OutboxJob): Promise<number> {
    const msg = await this.prisma.chatMessage.findUnique({
      where: { id: str(e.payload.messageId) ?? '' },
      select: {
        id: true,
        groupId: true,
        body: true,
        deletedAt: true,
        createdAt: true,
        membership: { select: { userId: true, user: { select: { profile: true } } } },
      },
    });
    if (!msg?.membership || msg.deletedAt || !msg.body) return 0;
    const author = msg.membership;
    const groupName = await this.groupName(msg.groupId);
    const bucket = Math.floor(msg.createdAt.getTime() / (5 * 60_000));
    const preview = msg.body.replace(/\s+/g, ' ').slice(0, 80);
    const others = (await this.members(msg.groupId)).filter((u) => u !== author.userId);
    return this.notifications.notifyMany(others, (uid) => ({
      userId: uid,
      template: 'CHAT_MESSAGE',
      vars: () => ({ groupName, author: displayNameOf(author.user.profile), preview }),
      dedupeKey: `chat:${msg.groupId}:${uid}:${bucket}`,
    }));
  }

  private async liveDrawAnnounced(e: OutboxJob): Promise<number> {
    const live = await this.prisma.liveDraw.findUnique({
      where: { id: str(e.payload.liveDrawId) ?? '' },
      select: { id: true, groupId: true, startsAt: true, status: true },
    });
    if (!live || live.status !== 'SCHEDULED') return 0;
    const groupName = await this.groupName(live.groupId);
    return this.notifications.notifyMany(await this.members(live.groupId), (uid) => ({
      userId: uid,
      template: 'LIVE_DRAW_ANNOUNCED',
      vars: (locale) => ({ groupName, time: formatDate(live.startsAt, locale) }),
      dedupeKey: `live-draw:${live.id}:${uid}`,
    }));
  }

  private async drawHeld(e: OutboxJob): Promise<number> {
    const draw = await this.prisma.payoutDraw.findUnique({
      where: { id: str(e.payload.drawId) ?? '' },
      select: { id: true, groupId: true, result: true },
    });
    if (!draw) return 0;
    const result = (draw.result as Array<{ membershipId: string; position: number }>) ?? [];
    const memberships = await this.prisma.membership.findMany({
      where: { id: { in: result.map((r) => r.membershipId) } },
      select: { id: true, userId: true },
    });
    const userOf = new Map(memberships.map((m) => [m.id, m.userId]));
    const groupName = await this.groupName(draw.groupId);
    let n = 0;
    for (const r of result) {
      const userId = userOf.get(r.membershipId);
      if (!userId) continue;
      // A live draw: the push must not give away the turn before the phone has shown the reveal.
      if (e.payload.live === true) {
        n += await this.notifications.notify({
          userId,
          template: 'LIVE_DRAW_HELD',
          vars: () => ({ groupName }),
          dedupeKey: `draw:${draw.id}:${userId}`,
        });
        continue;
      }
      n += await this.notifications.notify({
        userId,
        template: 'DRAW_HELD',
        vars: () => ({ groupName, position: String(r.position) }),
        dedupeKey: `draw:${draw.id}:${userId}`,
      });
    }
    return n;
  }

  /**
   * Goal Ekub: tells the member once their settled contributions reach their goal (their own, or
   * the group's). The dedupe key names the goal, so a new or raised goal can be celebrated again.
   */
  private async goalReached(contributionId: string, groupName: string): Promise<number> {
    const c = await this.prisma.contribution.findUnique({
      where: { id: contributionId },
      select: {
        obligation: {
          select: {
            membership: { select: { id: true, userId: true, goalName: true, goalAmount: true } },
            group: { select: { goalName: true, goalAmount: true } },
          },
        },
      },
    });
    if (!c) return 0;
    const { membership, group } = c.obligation;
    const goal = effectiveGoal(membership, group);
    if (!goal) return 0;
    const saved = await this.prisma.contributionObligation.aggregate({
      where: { membershipId: membership.id, status: 'SETTLED' },
      _sum: { amountDue: true },
    });
    if ((saved._sum.amountDue ?? 0n) < goal.amount) return 0;
    return this.notifications.notify({
      userId: membership.userId,
      template: 'GOAL_REACHED',
      vars: () => ({ groupName, goalName: goal.name, amount: formatAmount(goal.amount) }),
      dedupeKey: `goal-reached:${membership.id}:${goal.source}:${goal.amount}:${goal.name}`.slice(0, 200),
    });
  }

  private async contribution(type: string, e: OutboxJob): Promise<number> {
    const p = e.payload;
    if (type === 'contribution.payment_failed') {
      const payment = await this.prisma.paymentTransaction.findUnique({
        where: { id: str(p.paymentId) ?? '' },
        select: { amount: true, payerUserId: true },
      });
      if (!payment?.payerUserId) return 0;
      const groupName = await this.groupName(str(p.groupId)!);
      return this.notifications.notify({
        userId: payment.payerUserId,
        template: 'PAYMENT_FAILED',
        vars: () => ({ groupName, amount: formatAmount(payment.amount) }),
        dedupeKey: `payment-failed:${str(p.paymentId)}`,
      });
    }
    const c = await this.prisma.contribution.findUnique({
      where: { id: e.aggregateId },
      select: { payerUserId: true, amount: true, obligation: { select: { groupId: true } } },
    });
    if (!c) return 0;
    const groupName = await this.groupName(c.obligation.groupId);
    const vars = () => ({ groupName, amount: formatAmount(c.amount) });
    switch (type) {
      case 'contribution.confirmed':
        return (
          (await this.notifications.notify({
            userId: c.payerUserId,
            template: 'PAYMENT_CONFIRMED',
            vars,
            dedupeKey: `contribution-confirmed:${e.aggregateId}`,
          })) + (await this.goalReached(e.aggregateId, groupName))
        );
      case 'contribution.denied':
        return this.notifications.notify({
          userId: c.payerUserId,
          template: 'CONTRIBUTION_DENIED',
          vars: () => ({ ...vars(), reason: str(p.reason) ?? '-' }),
          dedupeKey: `contribution-denied:${e.aggregateId}`,
        });
      case 'contribution.attestation_requested': {
        const attester = str(p.attesterUserId);
        return attester
          ? this.notifications.notify({
              userId: attester,
              template: 'ATTESTATION_REQUESTED',
              vars,
              dedupeKey: `attest:${e.aggregateId}:${attester}`,
            })
          : 0;
      }
      case 'contribution.attestation_escalated': {
        const organizer = str(p.organizerUserId);
        return organizer && organizer !== c.payerUserId
          ? this.notifications.notify({
              userId: organizer,
              template: 'ATTESTATION_REQUESTED',
              vars,
              dedupeKey: `attest:${e.aggregateId}:${organizer}`,
            })
          : 0;
      }
      default:
        return 0;
    }
  }

  private async obligation(type: string, e: OutboxJob): Promise<number> {
    const ob = await this.prisma.contributionObligation.findUnique({
      where: { id: e.aggregateId },
      include: {
        membership: { select: { userId: true } },
        group: { select: { name: true, organizerId: true } },
        round: { select: { id: true, roundNumber: true } },
      },
    });
    if (!ob) return 0;
    const groupName = ob.group.name;
    if (type === 'obligation.defaulted') {
      return this.notifications.notify({
        userId: ob.membership.userId,
        template: 'OBLIGATION_DEFAULTED',
        vars: () => ({ groupName }),
        dedupeKey: `obligation-defaulted:${ob.id}`,
      });
    }
    let n = await this.notifications.notify({
      userId: ob.membership.userId,
      template: 'OBLIGATION_OVERDUE',
      vars: () => ({ groupName, amount: formatAmount(ob.amountDue + ob.lateFeeDue) }),
      dedupeKey: `obligation-overdue:${ob.id}`,
    });
    // Organizer digest: one notice per round, however many members are late.
    if (ob.group.organizerId !== ob.membership.userId) {
      n += await this.notifications.notify({
        userId: ob.group.organizerId,
        template: 'ORGANIZER_MEMBER_OVERDUE',
        vars: () => ({ groupName, roundNumber: String(ob.round.roundNumber) }),
        dedupeKey: `organizer-overdue:${ob.round.id}`,
      });
    }
    return n;
  }

  private async payout(type: string, e: OutboxJob): Promise<number> {
    const map = PAYOUT_TEMPLATES[type];
    if (!map) return 0;
    const p = e.payload;
    let requestId = str(p.payoutRequestId);
    if (!requestId) {
      const payout = await this.prisma.payout.findUnique({
        where: { id: str(p.payoutId) ?? e.aggregateId },
        select: { payoutRequestId: true },
      });
      requestId = payout?.payoutRequestId;
    }
    if (!requestId) return 0;
    const req = await this.prisma.payoutRequest.findUnique({
      where: { id: requestId },
      include: {
        recipient: { select: { userId: true } },
        group: { select: { name: true, organizerId: true } },
      },
    });
    if (!req) return 0;
    const audience = [
      ...(map.recipient ? [req.recipient.userId] : []),
      ...(map.organizer ? [req.group.organizerId] : []),
    ];
    return this.notifications.notifyMany(audience, (uid) => ({
      userId: uid,
      template: map.template,
      vars: () => ({ groupName: req.group.name, amount: formatAmount(req.amount) }),
      dedupeKey: `${type}:${e.eventId}:${uid}`,
    }));
  }

  private async refund(e: OutboxJob): Promise<number> {
    const refund = await this.prisma.refundRequest.findUnique({
      where: { id: e.aggregateId },
      select: { amount: true, originalPayment: { select: { payerUserId: true } } },
    });
    const userId = refund?.originalPayment.payerUserId;
    if (!refund || !userId) return 0;
    return this.notifications.notify({
      userId,
      template: 'REFUND_COMPLETED',
      vars: () => ({ amount: formatAmount(refund.amount) }),
      dedupeKey: `refund-completed:${e.aggregateId}`,
    });
  }

  private async subscription(type: string, e: OutboxJob): Promise<number> {
    const template = (
      {
        'subscription.activated': 'SUBSCRIPTION_ACTIVATED',
        'subscription.expired': 'SUBSCRIPTION_EXPIRED',
        'subscription.payment_failed': 'SUBSCRIPTION_PAYMENT_FAILED',
      } as Record<string, TemplateKey>
    )[type];
    if (!template) return 0;
    const sub = await this.prisma.subscription.findUnique({
      where: { id: e.aggregateId },
      select: { userId: true, plan: { select: { name: true } } },
    });
    if (!sub) return 0;
    return this.notifications.notify({
      userId: sub.userId,
      template,
      vars: () => ({ planName: sub.plan.name }),
      dedupeKey: `${type}:${e.aggregateId}`,
    });
  }

  private async featured(e: OutboxJob): Promise<number> {
    const p = e.payload;
    const userId = str(p.userId);
    const groupId = str(p.groupId);
    const endsAt = str(p.endsAt);
    if (!userId || !groupId || !endsAt) return 0;
    const groupName = await this.groupName(groupId);
    return this.notifications.notify({
      userId,
      template: 'FEATURED_LISTING_ACTIVE',
      vars: (locale) => ({ groupName, endsOn: formatDate(new Date(endsAt), locale) }),
      dedupeKey: `featured:${e.aggregateId}`,
    });
  }

  private async referralRewarded(e: OutboxJob): Promise<number> {
    const p = e.payload;
    const userId = str(p.userId);
    const amount = (p.amount as { amount?: string } | undefined)?.amount;
    if (!userId || !amount) return 0;
    return this.notifications.notify({
      userId,
      template: 'REFERRAL_REWARD',
      vars: () => ({ amount, count: String(p.milestone ?? '') }),
      dedupeKey: `referral-reward:${userId}:${String(p.milestone)}`,
    });
  }

  /** The signer gets their copy; organisers see who has signed. */
  private async agreementSigned(e: OutboxJob): Promise<number> {
    const p = e.payload;
    const userId = str(p.userId);
    const groupId = str(p.groupId);
    const signatureId = str(p.signatureId);
    if (!userId || !groupId || !signatureId) return 0;
    const groupName = await this.groupName(groupId);
    let n = await this.notifications.notify({
      userId,
      template: 'AGREEMENT_SIGNED_COPY',
      vars: () => ({ groupName }),
      dedupeKey: `agreement-copy:${signatureId}`,
    });
    const profile = await this.prisma.userProfile.findUnique({ where: { userId } });
    const memberName = displayNameOf(profile);
    const organizers = [...new Set(await this.organizers(groupId))].filter((id) => id !== userId);
    n += await this.notifications.notifyMany(organizers, (uid) => ({
      userId: uid,
      template: 'AGREEMENT_SIGNED_BY_MEMBER',
      vars: () => ({ groupName, memberName }),
      dedupeKey: `agreement-signed:${signatureId}:${uid}`,
    }));
    return n;
  }

  private async transferRejected(e: OutboxJob): Promise<number> {
    const p = e.payload;
    const userId = str(p.payerUserId);
    if (!userId) return 0;
    const amount = (p.amount as { amount?: string } | undefined)?.amount ?? '';
    return this.notifications.notify({
      userId,
      template: 'TRANSFER_NOT_ACCEPTED',
      vars: () => ({ amount, reason: str(p.reason) ?? '-' }),
      dedupeKey: `manual-payment-rejected:${e.aggregateId}`,
    });
  }

  private async dispute(type: string, e: OutboxJob): Promise<number> {
    const d = await this.prisma.dispute.findUnique({
      where: { id: e.aggregateId },
      select: { referenceCode: true, raisedById: true, respondentId: true },
    });
    if (!d) return 0;
    const vars = () => ({ reference: d.referenceCode });
    const notify = (userId: string, template: TemplateKey) =>
      this.notifications.notify({ userId, template, vars, dedupeKey: `${type}:${e.eventId}:${userId}` });
    // Updates the actor caused are not echoed back to them.
    const actor = str(e.payload.actorUserId);
    const parties = [d.raisedById, ...(d.respondentId ? [d.respondentId] : [])].filter((u) => u !== actor);
    switch (type) {
      case 'dispute.opened': {
        let n = await notify(d.raisedById, 'DISPUTE_OPENED');
        if (d.respondentId) n += await notify(d.respondentId, 'DISPUTE_RAISED_AGAINST');
        return n;
      }
      case 'dispute.resolved':
        return (await Promise.all(parties.map((u) => notify(u, 'DISPUTE_RESOLVED')))).reduce(
          (a, b) => a + b,
          0,
        );
      case 'dispute.updated':
        return (await Promise.all(parties.map((u) => notify(u, 'DISPUTE_UPDATED')))).reduce(
          (a, b) => a + b,
          0,
        );
      default:
        return 0;
    }
  }

  // ---------------------------------------------------------------- lookups

  private async groupName(groupId: string): Promise<string> {
    const g = await this.prisma.ekubGroup.findUnique({ where: { id: groupId }, select: { name: true } });
    return g?.name ?? 'Ekub';
  }

  private async members(groupId: string): Promise<string[]> {
    return this.memberships(groupId, [...LIVE_MEMBER]);
  }

  private async memberships(groupId: string, statuses: string[]): Promise<string[]> {
    const rows = await this.prisma.membership.findMany({
      where: { groupId, status: { in: statuses as never } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  private async organizers(groupId: string): Promise<string[]> {
    const rows = await this.prisma.membership.findMany({
      where: { groupId, status: { in: [...LIVE_MEMBER] }, role: { in: ['ORGANIZER', 'GROUP_ADMIN'] } },
      select: { userId: true },
    });
    const group = await this.prisma.ekubGroup.findUnique({
      where: { id: groupId },
      select: { organizerId: true },
    });
    return [...rows.map((r) => r.userId), ...(group ? [group.organizerId] : [])];
  }
}
