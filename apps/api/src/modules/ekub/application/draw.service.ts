import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PayoutDraw } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { DrawEntry, DrawnPosition, drawPositions } from '../domain/draw';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { displayNameOf, GroupAccess } from './group-access';
import { MembershipEngine } from './membership-engine';

/** How to check a draw by hand; shown with every draw. */
export const DRAW_METHOD =
  'Each member’s ticket is SHA-256 of "<seed>:<membershipId>". Tickets sorted from lowest to ' +
  'highest take the free turns from earliest to latest.';

/**
 * The transparent draw for RANDOM_DRAW Ekubs: once every place is taken and confirmed, the
 * organizer holds it; each draw is stored with its seed and can never be changed.
 */
@Injectable()
export class DrawService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** Every draw of the group, newest first, plus whether one can be held now. */
  async list(principal: Principal, groupId: string) {
    const { group, rules, membership } = await this.access.member(groupId, principal.userId);
    const draws = await this.prisma.payoutDraw.findMany({
      where: { groupId },
      orderBy: { drawnAt: 'desc' },
    });
    const waiting = await this.waitingFor(groupId);
    return {
      method: rules.payoutAllocationMethod,
      howToCheck: DRAW_METHOD,
      canDraw:
        membership.role === 'ORGANIZER' &&
        rules.payoutAllocationMethod === 'RANDOM_DRAW' &&
        ['RECRUITING', 'READY'].includes(group.status) &&
        waiting.ready,
      waitingFor: waiting.reasons,
      draws: draws.map(view),
    };
  }

  async hold(principal: Principal, groupId: string, client: ClientInfo) {
    const draw = await this.prisma.inTransaction(async (tx) => {
      const { group, rules } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (rules.payoutAllocationMethod !== 'RANDOM_DRAW') {
        throw new AppError('POSITION_CONFLICT', 'This Ekub does not decide turns by a draw', {
          payoutAllocationMethod: rules.payoutAllocationMethod,
        });
      }
      if (!['RECRUITING', 'READY'].includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      const live = await tx.membership.findMany({
        where: { groupId, status: { in: LIVE_MEMBERSHIP } },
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

      const seed = randomBytes(32).toString('hex');
      const result = drawPositions(seed, entries, free);
      await tx.payoutPosition.createMany({
        data: result.map((r) => ({
          groupId,
          membershipId: r.membershipId,
          position: r.position,
          method: 'RANDOM_DRAW' as const,
        })),
      });
      const row = await tx.payoutDraw.create({
        data: {
          groupId,
          seed,
          participants: entries as object[],
          result: result as object[],
          positions: free,
          drawnById: principal.userId,
        },
      });
      // Members agreed to "turns by draw", not to a turn, so their confirmation stands.
      await this.engine.afterMembershipChange(tx, groupId);
      await tx.ekubGroup.update({ where: { id: groupId }, data: { version: { increment: 1 } } });
      await this.outbox.add(tx, {
        aggregateType: 'group',
        aggregateId: groupId,
        eventType: 'ekub.draw_held',
        payload: { groupId, drawId: row.id, userIds: live.map((m) => m.userId) },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.draw_held',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        changes: { drawId: row.id, seed, result: result.map((r) => [r.membershipId, r.position]) },
        ...clientAudit(client),
      });
      return row;
    });
    return view(draw);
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

function view(d: PayoutDraw) {
  return {
    id: d.id,
    drawnAt: d.drawnAt,
    seed: d.seed,
    positions: d.positions as number[],
    participants: d.participants as unknown as DrawEntry[],
    result: d.result as unknown as DrawnPosition[],
  };
}
