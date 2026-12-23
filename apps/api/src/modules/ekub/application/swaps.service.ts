import { Injectable, OnModuleInit } from '@nestjs/common';
import { ActorType, Prisma, PositionSwap } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addDays, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { OpsJobs } from '../../operations/application/ops-jobs';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { displayNameOf, GroupAccess, lockGroupRow } from './group-access';

/** A swap request stays open this long before it expires. */
export const SWAP_TTL_DAYS = 7;

const OPEN: PositionSwap['status'][] = ['AWAITING_MEMBER', 'AWAITING_APPROVAL'];
/**
 * A turn can move only before its round starts collecting: once it collects, members may already
 * have paid the current recipient directly, and that money must not end up with someone else.
 */
const MOVABLE_ROUND = ['SCHEDULED'];
const SWAPPABLE_GROUP = ['RECRUITING', 'READY', 'ACTIVE'];

type Decision = 'APPROVE' | 'REJECT';

/**
 * Turn swaps (docs/05): a member with a later turn asks a member with an earlier turn to trade.
 * The earlier member agrees, then the organizer approves, or staff when the platform runs the
 * Ekub or the organizer is one of the two. Applying a swap trades the two positions and the two
 * rounds' recipients in one locked transaction; every step is audited and announced.
 */
@Injectable()
export class SwapsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccess,
    private readonly clock: Clock,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly opsJobs: OpsJobs,
  ) {}

  onModuleInit(): void {
    this.opsJobs.register('swap-expiry', { everyMs: 60 * 60_000, run: () => this.expireStale() });
  }

  // ---------------------------------------------------------------- reads

  /** All swaps of the group, newest first: every member can see how turns changed. */
  async list(principal: Principal, groupId: string) {
    const { group, membership } = await this.access.member(groupId, principal.userId);
    const rows = await this.prisma.positionSwap.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const people = await this.people(rows);
    return rows.map((s) => view(s, people, membership.id, approverOf(group, s, people)));
  }

  // ---------------------------------------------------------------- member actions

  async request(
    principal: Principal,
    groupId: string,
    input: { counterpartMembershipId: string; note?: string },
    client: ClientInfo,
  ) {
    const swap = await this.prisma
      .inTransaction(async (tx) => {
        const { group, membership } = await this.access.member(groupId, principal.userId, {
          statuses: [...LIVE_MEMBERSHIP],
          lock: tx,
        });
        if (!SWAPPABLE_GROUP.includes(group.status)) throw notAllowed('GROUP_STATE');
        if (input.counterpartMembershipId === membership.id) throw notAllowed('SAME_MEMBER');
        const counterpart = await tx.membership.findFirst({
          where: { id: input.counterpartMembershipId, groupId, status: { in: [...LIVE_MEMBERSHIP] } },
        });
        if (!counterpart) throw new AppError('NOT_FOUND');
        const [mine, theirs] = await Promise.all([
          tx.payoutPosition.findUnique({
            where: { groupId_membershipId: { groupId, membershipId: membership.id } },
          }),
          tx.payoutPosition.findUnique({
            where: { groupId_membershipId: { groupId, membershipId: counterpart.id } },
          }),
        ]);
        if (!mine || !theirs) throw notAllowed('NO_TURN_YET');
        // Only a later turn asks for an earlier one: nobody is pushed back without asking.
        if (mine.position <= theirs.position) throw notAllowed('ASK_FOR_AN_EARLIER_TURN');
        await this.assertTurnsMovable(tx, groupId, [mine.position, theirs.position]);
        const open = await tx.positionSwap.count({
          where: {
            groupId,
            status: { in: OPEN },
            OR: [
              { requesterMembershipId: { in: [membership.id, counterpart.id] } },
              { counterpartMembershipId: { in: [membership.id, counterpart.id] } },
            ],
          },
        });
        if (open) throw new AppError('SWAP_ALREADY_OPEN');
        const row = await tx.positionSwap.create({
          data: {
            groupId,
            requesterMembershipId: membership.id,
            counterpartMembershipId: counterpart.id,
            requesterPosition: mine.position,
            counterpartPosition: theirs.position,
            note: input.note?.trim() || null,
            expiresAt: addDays(this.clock.now(), SWAP_TTL_DAYS),
          },
        });
        await this.event(tx, row, 'group.swap_requested', { counterpartUserId: counterpart.userId });
        await this.record(tx, row, 'CUSTOMER', principal.userId, 'swap.requested', client);
        return row;
      })
      .catch((err: unknown) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError('SWAP_ALREADY_OPEN');
        }
        throw err;
      });
    return this.one(principal, swap.id);
  }

  /** The member with the earlier turn agrees or declines. */
  async respond(principal: Principal, swapId: string, accept: boolean, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const swap = await this.locked(tx, swapId);
      const counterpart = await tx.membership.findUniqueOrThrow({
        where: { id: swap.counterpartMembershipId },
      });
      if (counterpart.userId !== principal.userId) {
        await this.access.member(swap.groupId, principal.userId); // non-members get 404
        throw new AppError('FORBIDDEN');
      }
      this.assertOpen(swap, 'AWAITING_MEMBER');
      const next = await tx.positionSwap.update({
        where: { id: swap.id },
        data: { status: accept ? 'AWAITING_APPROVAL' : 'DECLINED', counterpartDecidedAt: this.clock.now() },
      });
      await this.event(tx, next, accept ? 'group.swap_agreed' : 'group.swap_declined');
      await this.record(
        tx,
        next,
        'CUSTOMER',
        principal.userId,
        accept ? 'swap.agreed' : 'swap.declined',
        client,
      );
    });
    return this.one(principal, swapId);
  }

  /** The requester withdraws while the swap is still open. */
  async cancel(principal: Principal, swapId: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const swap = await this.locked(tx, swapId);
      const requester = await tx.membership.findUniqueOrThrow({ where: { id: swap.requesterMembershipId } });
      if (requester.userId !== principal.userId) {
        await this.access.member(swap.groupId, principal.userId);
        throw new AppError('FORBIDDEN');
      }
      this.assertOpen(swap);
      const next = await tx.positionSwap.update({ where: { id: swap.id }, data: { status: 'CANCELLED' } });
      await this.record(tx, next, 'CUSTOMER', principal.userId, 'swap.cancelled', client);
    });
    return this.one(principal, swapId);
  }

  /** The organizer approves or rejects, unless the platform runs the Ekub or they are a party. */
  async organizerDecide(
    principal: Principal,
    swapId: string,
    input: { decision: Decision; note?: string },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const swap = await this.locked(tx, swapId);
      const { group, membership } = await this.access.member(swap.groupId, principal.userId, {
        statuses: [...LIVE_MEMBERSHIP],
      });
      if (membership.role !== 'ORGANIZER') throw new AppError('FORBIDDEN');
      if (approverOf(group, swap, await this.people([swap])) !== 'ORGANIZER') {
        throw new AppError('FORBIDDEN', 'Digital Ekub staff decide this swap', { approver: 'STAFF' });
      }
      await this.decideInTx(tx, swap, input, { type: 'CUSTOMER', id: principal.userId }, client);
    });
    return this.one(principal, swapId);
  }

  // ---------------------------------------------------------------- staff

  async staffList(status?: PositionSwap['status']) {
    const rows = await this.prisma.positionSwap.findMany({
      where: { status: status ?? 'AWAITING_APPROVAL' },
      orderBy: { createdAt: 'asc' },
      include: { group: { select: { id: true, name: true, managedByPlatform: true, organizerId: true } } },
      take: 200,
    });
    const people = await this.people(rows);
    return rows.map((s) => ({
      ...view(s, people, null, approverOf(s.group, s, people)),
      group: { id: s.group.id, name: s.group.name, managedByPlatform: s.group.managedByPlatform },
    }));
  }

  async staffDecide(
    staff: Principal,
    swapId: string,
    input: { decision: Decision; note?: string },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const swap = await this.locked(tx, swapId);
      await this.decideInTx(tx, swap, input, { type: 'STAFF', id: staff.userId }, client);
    });
    const [row] = await this.staffListById(swapId);
    return row!;
  }

  // ---------------------------------------------------------------- ticks

  async expireStale(): Promise<number> {
    const stale = await this.prisma.positionSwap.findMany({
      where: { status: { in: OPEN }, expiresAt: { lte: this.clock.now() } },
      take: 500,
    });
    for (const s of stale) {
      await this.prisma.inTransaction(async (tx) => {
        const swap = await this.locked(tx, s.id);
        if (!OPEN.includes(swap.status)) return;
        const next = await tx.positionSwap.update({ where: { id: swap.id }, data: { status: 'EXPIRED' } });
        await this.record(tx, next, 'SYSTEM', null, 'swap.expired', null);
      });
    }
    return stale.length;
  }

  // ---------------------------------------------------------------- internals

  private async decideInTx(
    tx: Tx,
    swap: PositionSwap,
    input: { decision: Decision; note?: string },
    actor: { type: ActorType; id: string },
    client: ClientInfo,
  ) {
    this.assertOpen(swap, 'AWAITING_APPROVAL');
    const note = input.note?.trim() || null;
    if (input.decision === 'REJECT') {
      if (!note || note.length < 3) throw new AppError('REJECTION_REASON_REQUIRED');
      const next = await tx.positionSwap.update({
        where: { id: swap.id },
        data: {
          status: 'REJECTED',
          deciderId: actor.id,
          deciderType: actor.type,
          decisionNote: note,
          decidedAt: this.clock.now(),
        },
      });
      await this.event(tx, next, 'group.swap_rejected');
      await this.record(tx, next, actor.type, actor.id, 'swap.rejected', client, note);
      return;
    }
    await lockGroupRow(tx, swap.groupId);
    const positions = await tx.payoutPosition.findMany({
      where: {
        groupId: swap.groupId,
        membershipId: { in: [swap.requesterMembershipId, swap.counterpartMembershipId] },
      },
    });
    const req = positions.find((p) => p.membershipId === swap.requesterMembershipId);
    const cp = positions.find((p) => p.membershipId === swap.counterpartMembershipId);
    // Turns changed since the request (another swap, a draw): the agreement no longer holds.
    if (req?.position !== swap.requesterPosition || cp?.position !== swap.counterpartPosition) {
      throw notAllowed('TURNS_CHANGED');
    }
    await this.assertTurnsMovable(tx, swap.groupId, [swap.requesterPosition, swap.counterpartPosition]);

    // (group, position) is unique: park one row on 0 while the other moves.
    await tx.payoutPosition.update({ where: { id: req.id }, data: { position: 0 } });
    await tx.payoutPosition.update({ where: { id: cp.id }, data: { position: swap.requesterPosition } });
    await tx.payoutPosition.update({ where: { id: req.id }, data: { position: swap.counterpartPosition } });
    const rounds = await tx.round.findMany({
      where: {
        groupId: swap.groupId,
        roundNumber: { in: [swap.requesterPosition, swap.counterpartPosition] },
      },
    });
    for (const r of rounds) {
      await tx.round.update({
        where: { id: r.id },
        data: {
          recipientMembershipId:
            r.roundNumber === swap.counterpartPosition
              ? swap.requesterMembershipId
              : swap.counterpartMembershipId,
          version: { increment: 1 },
        },
      });
    }
    await tx.ekubGroup.update({ where: { id: swap.groupId }, data: { version: { increment: 1 } } });
    const next = await tx.positionSwap.update({
      where: { id: swap.id },
      data: {
        status: 'APPROVED',
        deciderId: actor.id,
        deciderType: actor.type,
        decisionNote: note,
        decidedAt: this.clock.now(),
      },
    });
    await this.event(tx, next, 'group.swap_approved');
    await this.record(tx, next, actor.type, actor.id, 'swap.approved', client, note);
  }

  private async assertTurnsMovable(tx: Tx, groupId: string, positions: number[]) {
    const rounds = await tx.round.findMany({
      where: { groupId, roundNumber: { in: positions } },
      select: { roundNumber: true, status: true, _count: { select: { payoutRequests: true } } },
    });
    for (const r of rounds) {
      if (!MOVABLE_ROUND.includes(r.status) || r._count.payoutRequests > 0) {
        throw notAllowed('PAYOUT_STARTED', { roundNumber: r.roundNumber });
      }
    }
  }

  private assertOpen(swap: PositionSwap, status?: PositionSwap['status']) {
    if (!OPEN.includes(swap.status) || swap.expiresAt <= this.clock.now()) {
      throw new AppError('SWAP_NOT_OPEN', undefined, { swapStatus: swap.status });
    }
    if (status && swap.status !== status)
      throw new AppError('SWAP_NOT_OPEN', undefined, { swapStatus: swap.status });
  }

  private async locked(tx: Tx, swapId: string): Promise<PositionSwap> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM position_swaps WHERE id = ${swapId}::uuid FOR UPDATE`,
    );
    if (!rows.length) throw new AppError('NOT_FOUND');
    return tx.positionSwap.findUniqueOrThrow({ where: { id: swapId } });
  }

  private async one(principal: Principal, swapId: string) {
    const s = await this.prisma.positionSwap.findUniqueOrThrow({ where: { id: swapId } });
    const { group, membership } = await this.access.member(s.groupId, principal.userId);
    const people = await this.people([s]);
    return view(s, people, membership.id, approverOf(group, s, people));
  }

  private async staffListById(swapId: string) {
    const s = await this.prisma.positionSwap.findUniqueOrThrow({
      where: { id: swapId },
      include: { group: { select: { id: true, name: true, managedByPlatform: true, organizerId: true } } },
    });
    const people = await this.people([s]);
    return [
      {
        ...view(s, people, null, approverOf(s.group, s, people)),
        group: { id: s.group.id, name: s.group.name, managedByPlatform: s.group.managedByPlatform },
      },
    ];
  }

  private async people(rows: PositionSwap[]): Promise<People> {
    const ids = [...new Set(rows.flatMap((r) => [r.requesterMembershipId, r.counterpartMembershipId]))];
    const ms = await this.prisma.membership.findMany({
      where: { id: { in: ids } },
      include: { user: { select: { profile: true } } },
    });
    return new Map(ms.map((m) => [m.id, { name: displayNameOf(m.user.profile), userId: m.userId }]));
  }

  private async event(tx: Tx, s: PositionSwap, eventType: string, extra: Record<string, unknown> = {}) {
    await this.outbox.add(tx, {
      aggregateType: 'position_swap',
      aggregateId: s.id,
      eventType,
      payload: { groupId: s.groupId, swapId: s.id, ...extra },
    });
  }

  private async record(
    tx: Tx,
    s: PositionSwap,
    actorType: ActorType,
    actorId: string | null,
    action: string,
    client: ClientInfo | null,
    reason?: string | null,
  ) {
    await this.audit.record(tx, {
      actorType,
      actorId,
      action,
      resourceType: 'position_swap',
      resourceId: s.id,
      groupId: s.groupId,
      outcome: 'SUCCESS',
      reason: reason ?? undefined,
      changes: {
        status: s.status,
        requester: [s.requesterMembershipId, s.requesterPosition],
        counterpart: [s.counterpartMembershipId, s.counterpartPosition],
      },
      ...(client ? clientAudit(client) : {}),
    });
  }
}

type People = Map<string, { name: string; userId: string }>;

/** Who approves: staff when the platform runs the Ekub or the organizer is one of the two. */
export function approverOf(
  group: { managedByPlatform: boolean; organizerId: string },
  swap: Pick<PositionSwap, 'requesterMembershipId' | 'counterpartMembershipId'>,
  people: People,
): 'ORGANIZER' | 'STAFF' {
  if (group.managedByPlatform) return 'STAFF';
  const parties = [swap.requesterMembershipId, swap.counterpartMembershipId].map(
    (id) => people.get(id)?.userId,
  );
  return parties.includes(group.organizerId) ? 'STAFF' : 'ORGANIZER';
}

function notAllowed(reason: string, extra: Record<string, unknown> = {}) {
  return new AppError('SWAP_NOT_ALLOWED', undefined, { reason, ...extra });
}

function view(s: PositionSwap, people: People, viewerMembershipId: string | null, approver: string) {
  return {
    id: s.id,
    groupId: s.groupId,
    status: s.status,
    requester: {
      membershipId: s.requesterMembershipId,
      displayName: people.get(s.requesterMembershipId)?.name ?? 'Member',
      position: s.requesterPosition,
    },
    counterpart: {
      membershipId: s.counterpartMembershipId,
      displayName: people.get(s.counterpartMembershipId)?.name ?? 'Member',
      position: s.counterpartPosition,
    },
    note: s.note,
    decisionNote: s.decisionNote,
    decidedBy: s.deciderType === 'STAFF' ? 'STAFF' : s.deciderType ? 'ORGANIZER' : null,
    approver,
    youAre:
      viewerMembershipId === s.requesterMembershipId
        ? 'REQUESTER'
        : viewerMembershipId === s.counterpartMembershipId
          ? 'COUNTERPART'
          : null,
    expiresAt: s.expiresAt,
    createdAt: s.createdAt,
    decidedAt: s.decidedAt,
  };
}
