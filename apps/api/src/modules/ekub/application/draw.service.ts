import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { EkubGroup, EkubRuleVersion, LiveDraw, PayoutDraw } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { sha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { DrawEntry, DrawnPosition, drawPositions } from '../domain/draw';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { ChatService } from './chat.service';
import { displayNameOf, GroupAccess, lockGroupRow } from './group-access';
import { MembershipEngine } from './membership-engine';

/** How to check a draw by hand; shown with every draw. */
export const DRAW_METHOD =
  'Each member’s ticket is SHA-256 of "<seed>:<membershipId>". Tickets sorted from lowest to ' +
  'highest take the free turns from earliest to latest.';

/** A live draw is announced at least this far ahead, so members can open the app in time… */
export const LIVE_DRAW_MIN_LEAD_MS = 60_000;
/** …and at most this far. */
export const LIVE_DRAW_MAX_LEAD_MS = 14 * 24 * 3600_000;
/** Phones start the reveal this long after the start, the same moment on every phone. */
export const LIVE_REVEAL_LEAD_MS = 4_000;
/** Each turn is revealed this long after the one before. */
export const LIVE_REVEAL_STEP_MS = 3_500;

/**
 * The transparent draw for RANDOM_DRAW Ekubs: once every place is taken and confirmed, the
 * organizer holds it now, or announces a live draw that every member watches. Each draw is
 * stored with its seed and can never be changed.
 */
@Injectable()
export class DrawService {
  private readonly logger = new Logger(DrawService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly cipher: FieldCipher,
    private readonly chat: ChatService,
  ) {}

  /** Every draw of the group, newest first, plus whether one can be held now. */
  async list(principal: Principal, groupId: string) {
    const { group, rules, membership } = await this.access.member(groupId, principal.userId);
    const draws = await this.prisma.payoutDraw.findMany({
      where: { groupId },
      orderBy: { drawnAt: 'desc' },
    });
    const waiting = await this.waitingFor(groupId);
    const announced = await this.prisma.liveDraw.count({ where: { groupId, status: 'SCHEDULED' } });
    return {
      method: rules.payoutAllocationMethod,
      howToCheck: DRAW_METHOD,
      canDraw:
        membership.role === 'ORGANIZER' &&
        rules.payoutAllocationMethod === 'RANDOM_DRAW' &&
        ['RECRUITING', 'READY'].includes(group.status) &&
        waiting.ready &&
        announced === 0,
      waitingFor: waiting.reasons,
      draws: draws.map(view),
    };
  }

  /** The organizer holds the draw now. */
  async hold(principal: Principal, groupId: string, client: ClientInfo) {
    const draw = await this.prisma.inTransaction(async (tx) => {
      const { group, rules } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (await tx.liveDraw.count({ where: { groupId, status: 'SCHEDULED' } }))
        throw new AppError('LIVE_DRAW_ANNOUNCED');
      const seed = randomBytes(32).toString('hex');
      const { row } = await this.drawIn(tx, group, rules, seed, principal.userId, null);
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.draw_held',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        changes: { drawId: row.id, seed, result: resultPairs(row) },
        ...clientAudit(client),
      });
      return row;
    });
    return view(draw);
  }

  // ------------------------------------------------------------------------------ live draws

  /**
   * The organizer announces a live draw: the seed is drawn now and only its SHA-256 is shown, so
   * nobody can pick a seed later; the members in the draw are fixed now too.
   */
  async announce(principal: Principal, groupId: string, startsAt: Date, client: ClientInfo) {
    const lead = startsAt.getTime() - Date.now();
    if (!(lead >= LIVE_DRAW_MIN_LEAD_MS && lead <= LIVE_DRAW_MAX_LEAD_MS)) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Start the live draw between 1 minute and 14 days from now',
        {},
        [{ field: 'startsAt', code: 'OUT_OF_RANGE' }],
      );
    }
    const live = await this.prisma.inTransaction(async (tx) => {
      const { group, rules } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      const { entries } = await this.readyEntries(tx, group, rules);
      if (await tx.liveDraw.count({ where: { groupId, status: 'SCHEDULED' } }))
        throw new AppError('LIVE_DRAW_ANNOUNCED');
      const seed = randomBytes(32).toString('hex');
      const id = await tx.$queryRaw<Array<{ id: string }>>`SELECT uuidv7() AS id`.then((r) => r[0]!.id);
      const row = await tx.liveDraw.create({
        data: {
          id,
          groupId,
          startsAt,
          commitment: sha256Hex(seed),
          seedSealed: this.cipher.encrypt(seed, liveDrawAad(id)),
          participants: entries as object[],
          createdById: principal.userId,
        },
      });
      await tx.ekubGroup.update({ where: { id: groupId }, data: { version: { increment: 1 } } });
      await this.outbox.add(tx, {
        aggregateType: 'group',
        aggregateId: groupId,
        eventType: 'ekub.live_draw_announced',
        payload: { groupId, liveDrawId: row.id, startsAt: startsAt.toISOString() },
      });
      await this.chat.postEvent(tx, groupId, `live-draw-announced:${row.id}`, {
        type: 'LIVE_DRAW_ANNOUNCED',
        liveDrawId: row.id,
        startsAt: startsAt.toISOString(),
        commitment: row.commitment,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.live_draw_announced',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        changes: { liveDrawId: row.id, startsAt: startsAt.toISOString(), commitment: row.commitment },
        ...clientAudit(client),
      });
      return row;
    });
    return this.liveView(live, null);
  }

  /** The organizer calls off an announced draw before it starts. */
  async cancelLive(principal: Principal, groupId: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      const live = await tx.liveDraw.findFirst({ where: { groupId, status: 'SCHEDULED' } });
      if (!live) throw new AppError('NOT_FOUND');
      if (live.startsAt.getTime() <= Date.now()) throw new AppError('LIVE_DRAW_NOT_OPEN');
      const row = await tx.liveDraw.update({
        where: { id: live.id },
        data: { status: 'CANCELLED', endedAt: new Date() },
      });
      await this.chat.postEvent(tx, groupId, `live-draw-cancelled:${row.id}`, {
        type: 'LIVE_DRAW_CANCELLED',
        liveDrawId: row.id,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.live_draw_cancelled',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        changes: { liveDrawId: row.id },
        ...clientAudit(client),
      });
      return this.liveView(row, null);
    });
  }

  /**
   * What members watch: the latest live draw with the server's clock. Once the start time has
   * passed, the first member to look holds the draw (the job tick does it too).
   */
  async live(principal: Principal, groupId: string) {
    await this.access.member(groupId, principal.userId);
    let row = await this.prisma.liveDraw.findFirst({ where: { groupId }, orderBy: { createdAt: 'desc' } });
    if (row?.status === 'SCHEDULED' && row.startsAt.getTime() <= Date.now()) {
      row = await this.holdLive(row.id);
    }
    const draw = row?.drawId ? await this.prisma.payoutDraw.findUnique({ where: { id: row.drawId } }) : null;
    return { serverTime: new Date(), live: row ? this.liveView(row, draw) : null };
  }

  /** Job tick: holds every announced draw whose start has passed. */
  async holdDueLiveDraws(): Promise<number> {
    const due = await this.prisma.liveDraw.findMany({
      where: { status: 'SCHEDULED', startsAt: { lte: new Date() } },
      select: { id: true },
      take: 50,
    });
    let held = 0;
    for (const d of due) {
      try {
        if ((await this.holdLive(d.id)).status === 'HELD') held++;
      } catch (err) {
        this.logger.warn({ liveDrawId: d.id, err: (err as Error).message }, 'live draw not held');
      }
    }
    return held;
  }

  /** Holds one announced draw under the group lock; a second caller finds it already held. */
  private async holdLive(liveDrawId: string): Promise<LiveDraw> {
    return this.prisma.inTransaction(async (tx) => {
      const first = await tx.liveDraw.findUniqueOrThrow({ where: { id: liveDrawId } });
      await lockGroupRow(tx, first.groupId);
      const live = await tx.liveDraw.findUniqueOrThrow({ where: { id: liveDrawId } });
      if (live.status !== 'SCHEDULED') return live;
      const group = await tx.ekubGroup.findUniqueOrThrow({
        where: { id: live.groupId },
        include: { currentRuleVersion: true },
      });
      const seed = this.cipher.decrypt(live.seedSealed, liveDrawAad(live.id));
      try {
        const { row } = await this.drawIn(tx, group, group.currentRuleVersion!, seed, live.createdById, live);
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          actorId: null,
          action: 'ekub.draw_held',
          resourceType: 'ekub_group',
          resourceId: group.id,
          groupId: group.id,
          outcome: 'SUCCESS',
          changes: { drawId: row.id, liveDrawId: live.id, seed, result: resultPairs(row) },
        });
        return tx.liveDraw.update({
          where: { id: live.id },
          data: { status: 'HELD', drawId: row.id, endedAt: new Date() },
        });
      } catch (err) {
        if (!(err instanceof AppError)) throw err;
        // Someone left or the rules changed after it was announced: the organizer announces again.
        const reason = String(err.extensions.reason ?? err.code).slice(0, 40);
        await this.chat.postEvent(tx, group.id, `live-draw-failed:${live.id}`, {
          type: 'LIVE_DRAW_FAILED',
          liveDrawId: live.id,
          reason,
        });
        return tx.liveDraw.update({
          where: { id: live.id },
          data: { status: 'FAILED', reason, endedAt: new Date() },
        });
      }
    });
  }

  private liveView(l: LiveDraw, draw: PayoutDraw | null) {
    const participants = l.participants as unknown as DrawEntry[];
    return {
      id: l.id,
      status: l.status,
      startsAt: l.startsAt,
      commitment: l.commitment,
      announcedAt: l.createdAt,
      participants,
      reason: l.reason,
      revealAt: new Date(l.startsAt.getTime() + LIVE_REVEAL_LEAD_MS),
      revealStepMs: LIVE_REVEAL_STEP_MS,
      draw: draw ? view(draw) : null,
    };
  }

  // ------------------------------------------------------------------------------ shared core

  /** Live members, and who is still without a turn; throws DRAW_NOT_READY with the reason. */
  private async readyEntries(tx: Tx, group: EkubGroup, rules: EkubRuleVersion) {
    if (rules.payoutAllocationMethod !== 'RANDOM_DRAW') {
      throw new AppError('POSITION_CONFLICT', 'This Ekub does not decide turns by a draw', {
        payoutAllocationMethod: rules.payoutAllocationMethod,
      });
    }
    if (!['RECRUITING', 'READY'].includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
    const live = await tx.membership.findMany({
      where: { groupId: group.id, status: { in: LIVE_MEMBERSHIP } },
      include: { user: { select: { profile: true } }, payoutPositions: { select: { position: true } } },
      orderBy: { id: 'asc' },
    });
    // Everyone is in and has agreed to the rules, so nobody joins or leaves knowing the result.
    if (live.length !== rules.maxMembers)
      throw new AppError('DRAW_NOT_READY', undefined, { reason: 'NOT_FULL' });
    if (live.some((m) => m.status !== 'CONFIRMED' || m.agreementHash !== rules.agreementHash)) {
      throw new AppError('DRAW_NOT_READY', undefined, { reason: 'NOT_ALL_CONFIRMED' });
    }
    const taken = new Set(live.flatMap((m) => m.payoutPositions.map((p) => p.position)));
    const entries: DrawEntry[] = live
      .filter((m) => m.payoutPositions.length === 0)
      .map((m) => ({ membershipId: m.id, displayName: displayNameOf(m.user.profile) }));
    if (!entries.length) throw new AppError('DRAW_NOT_READY', undefined, { reason: 'ALREADY_DRAWN' });
    const free = Array.from({ length: rules.maxMembers }, (_, i) => i + 1).filter((p) => !taken.has(p));
    return { live, entries, free };
  }

  private async drawIn(
    tx: Tx,
    group: EkubGroup,
    rules: EkubRuleVersion,
    seed: string,
    drawnById: string,
    announced: LiveDraw | null,
  ): Promise<{ row: PayoutDraw }> {
    const { live, entries, free } = await this.readyEntries(tx, group, rules);
    if (announced) {
      const fixed = (announced.participants as unknown as DrawEntry[]).map((e) => e.membershipId).join();
      if (fixed !== entries.map((e) => e.membershipId).join())
        throw new AppError('DRAW_NOT_READY', undefined, { reason: 'MEMBERS_CHANGED' });
    }
    const result = drawPositions(seed, entries, free);
    await tx.payoutPosition.createMany({
      data: result.map((r) => ({
        groupId: group.id,
        membershipId: r.membershipId,
        position: r.position,
        method: 'RANDOM_DRAW' as const,
      })),
    });
    const row = await tx.payoutDraw.create({
      data: {
        groupId: group.id,
        seed,
        participants: entries as object[],
        result: result as object[],
        positions: free,
        drawnById,
        commitment: announced?.commitment ?? null,
        committedAt: announced?.createdAt ?? null,
      },
    });
    // Members agreed to "turns by draw", not to a turn, so their confirmation stands.
    await this.engine.afterMembershipChange(tx, group.id);
    await tx.ekubGroup.update({ where: { id: group.id }, data: { version: { increment: 1 } } });
    await this.outbox.add(tx, {
      aggregateType: 'group',
      aggregateId: group.id,
      eventType: 'ekub.draw_held',
      payload: {
        groupId: group.id,
        drawId: row.id,
        userIds: live.map((m) => m.userId),
        live: announced !== null,
      },
    });
    await this.chat.postEvent(tx, group.id, `draw-held:${row.id}`, {
      type: 'DRAW_HELD',
      drawId: row.id,
      live: announced !== null,
      // Live draws: phones hold the list back until their reveal has shown it.
      revealAt: announced ? new Date(announced.startsAt.getTime() + LIVE_REVEAL_LEAD_MS).toISOString() : null,
      turns: result.map((r) => ({ position: r.position, displayName: r.displayName })),
    });
    return { row };
  }

  private async waitingFor(groupId: string): Promise<{ ready: boolean; reasons: string[] }> {
    const group = await this.prisma.ekubGroup.findUniqueOrThrow({
      where: { id: groupId },
      include: { currentRuleVersion: true },
    });
    const rules = group.currentRuleVersion!;
    const live = await this.prisma.membership.findMany({
      where: { groupId, status: { in: LIVE_MEMBERSHIP } },
      include: { payoutPositions: { select: { id: true } } },
    });
    const reasons: string[] = [];
    if (live.length < rules.maxMembers) reasons.push('NOT_FULL');
    if (live.some((m) => m.status !== 'CONFIRMED' || m.agreementHash !== rules.agreementHash))
      reasons.push('NOT_ALL_CONFIRMED');
    if (live.length && live.every((m) => m.payoutPositions.length > 0)) reasons.push('ALREADY_DRAWN');
    return { ready: reasons.length === 0, reasons };
  }
}

/** Binds a sealed seed to its live draw. */
export function liveDrawAad(liveDrawId: string): string {
  return `live-draw-seed:${liveDrawId}`;
}

function resultPairs(d: PayoutDraw): Array<[string, number]> {
  return (d.result as unknown as DrawnPosition[]).map((r) => [r.membershipId, r.position]);
}

function view(d: PayoutDraw) {
  return {
    id: d.id,
    drawnAt: d.drawnAt,
    seed: d.seed,
    commitment: d.commitment,
    committedAt: d.committedAt,
    positions: d.positions as number[],
    participants: d.participants as unknown as DrawEntry[],
    result: d.result as unknown as DrawnPosition[],
  };
}
