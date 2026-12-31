import { Injectable } from '@nestjs/common';
import type { FeeKind, FeeSchedule } from '@prisma/client';
import type { FeeRate, PlatformFees } from '../../../common/domain/platform-fees';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';

/**
 * The admin-set rates in force now (ACTIVE fee schedules, approved by a second admin with a legal
 * reference). Nothing here is hardcoded: with no active schedule a charge is simply absent.
 */
@Injectable()
export class PlatformFeesReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /**
   * The rate in force now. With a plan code, that plan's own rate if staff set one; otherwise (and
   * without a plan) the general rate, the one with no plan code.
   */
  async current(
    kind: FeeKind,
    db: Tx | PrismaService = this.prisma,
    planCode: string | null = null,
  ): Promise<FeeRate | null> {
    const now = this.clock.now();
    const find = (plan: string | null) =>
      db.feeSchedule.findFirst({
        where: {
          kind,
          planCode: plan,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
      });
    const row = (planCode ? await find(planCode) : null) ?? (await find(null));
    return row ? toRate(row) : null;
  }

  /** The code of the organizer's running plan, or null without one. */
  async planCodeOf(userId: string, db: Tx | PrismaService = this.prisma): Promise<string | null> {
    const sub = await db.subscription.findFirst({
      where: {
        userId,
        status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] },
        currentPeriodEnd: { gt: this.clock.now() },
      },
      select: { plan: { select: { code: true } } },
    });
    return sub?.plan.code ?? null;
  }

  /** The commission this organizer pays on Ekubs paid through the Digital Ekub account. */
  async commissionFor(userId: string, db: Tx | PrismaService = this.prisma): Promise<FeeRate | null> {
    return this.current('PAYOUT_SERVICE_FEE', db, await this.planCodeOf(userId, db));
  }

  /** The rates a new company-managed Ekub's members agree to: the commission is the organizer's. */
  async forCompanyEkub(organizerId: string, db: Tx | PrismaService = this.prisma): Promise<PlatformFees> {
    const [payoutServiceFee, lateFeeShare, guaranteeFund] = await Promise.all([
      this.commissionFor(organizerId, db),
      this.current('LATE_FEE_SHARE', db),
      this.current('GUARANTEE_FUND', db),
    ]);
    return { payoutServiceFee, lateFeeShare, guaranteeFund };
  }
}

export function toRate(r: FeeSchedule): FeeRate {
  const s = (v: bigint | null) => (v === null ? null : v.toString());
  return {
    scheduleId: r.id,
    code: r.code,
    version: r.version,
    calculation: r.calculation,
    basisPoints: r.basisPoints,
    fixedAmount: s(r.fixedAmount),
    minAmount: s(r.minAmount),
    maxAmount: s(r.maxAmount),
    disclosure: r.disclosureText as FeeRate['disclosure'],
  };
}
