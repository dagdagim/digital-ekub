import { Injectable } from '@nestjs/common';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import type { Principal } from '../../auth/domain/principal';
import { effectiveGoal, goalProgress } from '../domain/goal';
import { LIVE_MEMBERSHIP, PRE_ACTIVATION } from '../domain/state-machines';

/**
 * A member's savings goals across their Ekubs, for one "My goals" screen: each goal's progress,
 * how many more payments reach it, and whether this Ekub's remaining rounds get there.
 */
@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(principal: Principal) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId: principal.userId, status: { in: LIVE_MEMBERSHIP } },
      include: { group: { include: { currentRuleVersion: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const settled = await this.prisma.contributionObligation.groupBy({
      by: ['membershipId'],
      where: { membershipId: { in: memberships.map((m) => m.id) }, status: 'SETTLED' },
      _sum: { amountDue: true },
      _count: { _all: true },
    });
    const byMembership = new Map(settled.map((s) => [s.membershipId, s]));
    let target = 0n;
    let savedToward = 0n;
    let goals = 0;
    let reached = 0;
    const items = memberships
      .filter((m) => m.group.currentRuleVersion)
      .map((m) => {
        const g = m.group;
        const rules = g.currentRuleVersion!;
        const s = byMembership.get(m.id);
        const saved = s?._sum.amountDue ?? 0n;
        const paymentsMade = s?._count._all ?? 0;
        const goal = effectiveGoal(m, g);
        const progress = goal ? goalProgress(goal, saved) : null;
        const left = goal && goal.amount > saved ? goal.amount - saved : 0n;
        const amount = rules.contributionAmount;
        const paymentsToGoal = amount > 0n ? Number((left + amount - 1n) / amount) : 0;
        const paymentsLeftInEkub = Math.max(0, rules.numberOfRounds * rules.paymentsPerRound - paymentsMade);
        if (goal && progress) {
          goals++;
          if (progress.reached) reached++;
          target += goal.amount;
          savedToward += saved < goal.amount ? saved : goal.amount;
        }
        const open = PRE_ACTIVATION.includes(g.status) || g.status === 'ACTIVE' || g.status === 'SUSPENDED';
        return {
          groupId: g.id,
          groupName: g.name,
          groupStatus: g.status,
          frequency: rules.frequency,
          contribution: Money.ofSantim(amount).toJSON(),
          canSetGoal: open,
          goal: progress,
          paymentsToGoal: progress ? paymentsToGoal : null,
          paymentsLeftInEkub,
          /** The goal is reached within this Ekub's remaining rounds, paying each on time. */
          onTrack: progress ? progress.reached || paymentsToGoal <= paymentsLeftInEkub : null,
        };
      });
    return {
      items,
      total: goals
        ? {
            goals,
            reached,
            target: Money.ofSantim(target).toJSON(),
            saved: Money.ofSantim(savedToward).toJSON(),
            left: Money.ofSantim(target - savedToward).toJSON(),
            percent: Number((savedToward * 100n) / target),
          }
        : null,
    };
  }
}
