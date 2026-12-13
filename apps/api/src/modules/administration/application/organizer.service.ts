import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import type { Principal } from '../../auth/domain/principal';
import { EntitlementsService } from '../../users/application/entitlements.service';

const MANAGER_ROLES = ['ORGANIZER', 'GROUP_ADMIN'] as const;
const LIVE_GROUP = ['RECRUITING', 'READY', 'ACTIVE', 'SUSPENDED', 'PENDING_REVIEW', 'DRAFT'] as const;
const LIVE_ROUND = [
  'COLLECTING',
  'COLLECTION_COMPLETE',
  'OVERDUE',
  'PAYOUT_PENDING',
  'PAYOUT_IN_PROGRESS',
] as const;
const OUTSTANDING = ['DUE', 'PROCESSING', 'OVERDUE', 'DEFAULTED'] as const;
/** Group activity an organizer may see: member-facing lifecycle, never staff notes or reasons. */
const ACTIVITY_FAMILIES = [
  'group.',
  'membership.',
  'rule.',
  'round.',
  'contribution.',
  'obligation.',
  'payout.',
  'announcement.',
];

const m = (santim: bigint) => Money.ofSantim(santim).toJSON();

/**
 * Organizer dashboard and group views (docs/05 §14). Every read is scoped to groups where the
 * caller is ORGANIZER or GROUP_ADMIN; others get 404 (no existence leak).
 */
@Injectable()
export class OrganizerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly entitlements: EntitlementsService,
  ) {}

  async dashboard(principal: Principal) {
    const managed = await this.prisma.membership.findMany({
      where: {
        userId: principal.userId,
        role: { in: [...MANAGER_ROLES] },
        group: { status: { in: [...LIVE_GROUP] } },
      },
      select: {
        role: true,
        group: {
          select: {
            id: true,
            referenceCode: true,
            name: true,
            status: true,
            operatingMode: true,
            visibility: true,
            memberCount: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const ids = managed.map((x) => x.group.id);
    const now = this.clock.now();
    const [rounds, outstanding, pendingApplications, openDisputes, pendingPayouts] = await Promise.all([
      this.prisma.round.findMany({
        where: { groupId: { in: ids }, status: { in: [...LIVE_ROUND] } },
        select: {
          id: true,
          groupId: true,
          roundNumber: true,
          status: true,
          contributionDeadline: true,
          expectedPoolAmount: true,
          obligations: {
            select: {
              status: true,
              contributions: { where: { status: 'CONFIRMED' }, select: { amount: true } },
            },
          },
        },
      }),
      this.prisma.contributionObligation.groupBy({
        by: ['groupId', 'status'],
        where: { groupId: { in: ids }, status: { in: [...OUTSTANDING] } },
        _count: { _all: true },
        _sum: { amountDue: true },
      }),
      this.prisma.membershipApplication.groupBy({
        by: ['groupId'],
        where: { groupId: { in: ids }, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        _count: { _all: true },
      }),
      this.prisma.dispute.groupBy({
        by: ['groupId'],
        where: {
          groupId: { in: ids },
          status: { in: ['OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED'] },
        },
        _count: { _all: true },
      }),
      this.prisma.payoutRequest.groupBy({
        by: ['groupId'],
        where: { groupId: { in: ids }, status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
        _count: { _all: true },
      }),
    ]);
    const ent = await this.entitlements.of(principal.userId);
    const count = (rows: Array<{ groupId: string | null; _count: unknown }>, id: string) =>
      (rows.find((r) => r.groupId === id)?._count as { _all?: number } | undefined)?._all ?? 0;

    return {
      plan: { tier: ent.tier, maxActiveGroups: ent.maxActiveGroups, reports: ent.reports },
      groups: managed.map(({ role, group }) => {
        const round = rounds.find((r) => r.groupId === group.id);
        const owed = outstanding.filter((o) => o.groupId === group.id);
        const overdue = owed.filter((o) => o.status === 'OVERDUE' || o.status === 'DEFAULTED');
        return {
          ...group,
          myRole: role,
          currentRound: round
            ? {
                id: round.id,
                roundNumber: round.roundNumber,
                status: round.status,
                contributionDeadline: round.contributionDeadline,
                overdueByDeadline: round.contributionDeadline < now,
                expected: m(round.expectedPoolAmount),
                collected: m(
                  round.obligations.reduce(
                    (a, o) => a + o.contributions.reduce((b, c) => b + c.amount, 0n),
                    0n,
                  ),
                ),
                settledObligations: round.obligations.filter((o) => o.status === 'SETTLED').length,
                totalObligations: round.obligations.length,
              }
            : null,
          outstanding: {
            count: owed.reduce((a, o) => a + o._count._all, 0),
            amount: m(owed.reduce((a, o) => a + (o._sum.amountDue ?? 0n), 0n)),
            overdueCount: overdue.reduce((a, o) => a + o._count._all, 0),
          },
          pendingApplications: count(pendingApplications, group.id),
          openDisputes: count(openDisputes, group.id),
          pendingPayouts: count(pendingPayouts, group.id),
        };
      }),
    };
  }

  async outstanding(principal: Principal, groupId: string) {
    await this.requireManager(principal.userId, groupId);
    const rows = await this.prisma.contributionObligation.findMany({
      where: { groupId, status: { in: [...OUTSTANDING] } },
      include: {
        round: { select: { roundNumber: true } },
        membership: {
          select: {
            id: true,
            userId: true,
            user: {
              select: { profile: { select: { givenName: true, fatherName: true, displayName: true } } },
            },
          },
        },
        contributions: {
          where: { status: { in: ['CONFIRMED', 'PENDING_ATTESTATION'] } },
          select: { amount: true, status: true },
        },
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    const now = this.clock.now();
    return {
      data: rows.map((o) => {
        const paid = o.contributions
          .filter((c) => c.status === 'CONFIRMED')
          .reduce((a, c) => a + c.amount, 0n);
        const p = o.membership.user.profile;
        return {
          obligationId: o.id,
          roundNumber: o.round.roundNumber,
          membershipId: o.membership.id,
          member: p ? (p.displayName ?? `${p.givenName} ${p.fatherName}`) : 'Member',
          status: o.status,
          dueAt: o.dueAt,
          graceEndsAt: o.graceEndsAt,
          daysOverdue: o.dueAt < now ? Math.floor((now.getTime() - o.dueAt.getTime()) / 86_400_000) : 0,
          amountDue: m(o.amountDue + o.lateFeeDue),
          paid: m(paid),
          remaining: m(o.amountDue + o.lateFeeDue - paid > 0n ? o.amountDue + o.lateFeeDue - paid : 0n),
          awaitingConfirmation: o.contributions.some((c) => c.status === 'PENDING_ATTESTATION'),
        };
      }),
    };
  }

  async activity(principal: Principal, groupId: string, q: { cursor?: string; limit: number }) {
    await this.requireManager(principal.userId, groupId);
    let before: bigint | null = null;
    if (q.cursor) {
      if (!/^\d{1,19}$/.test(q.cursor)) {
        throw new AppError('VALIDATION_FAILED', 'Invalid cursor', {}, [{ field: 'cursor', code: 'INVALID' }]);
      }
      before = BigInt(q.cursor);
    }
    const where: Prisma.AuditLogWhereInput = {
      groupId,
      outcome: 'SUCCESS',
      actorType: { in: ['CUSTOMER', 'SYSTEM'] },
      OR: ACTIVITY_FAMILIES.map((f) => ({ action: { startsWith: f } })),
      ...(before !== null && { id: { lt: before } }),
    };
    const rows = await this.prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, take: q.limit + 1 });
    const more = rows.length > q.limit;
    const slice = more ? rows.slice(0, q.limit) : rows;
    return {
      data: slice.map((a) => ({
        id: a.id.toString(),
        occurredAt: a.occurredAt,
        action: a.action,
        actorType: a.actorType,
        actorId: a.actorType === 'CUSTOMER' ? a.actorId : null,
        resourceType: a.resourceType,
        resourceId: a.resourceId,
      })),
      page: { nextCursor: more ? slice[slice.length - 1]!.id.toString() : null, limit: q.limit },
    };
  }

  private async requireManager(userId: string, groupId: string): Promise<void> {
    const found = await this.prisma.membership.findFirst({
      where: { groupId, userId, role: { in: [...MANAGER_ROLES] } },
      select: { id: true },
    });
    if (!found) throw new AppError('NOT_FOUND');
  }
}
