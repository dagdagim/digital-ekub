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

  async current(kind: FeeKind, db: Tx | PrismaService = this.prisma): Promise<FeeRate | null> {
    const now = this.clock.now();
    const row = await db.feeSchedule.findFirst({
      where: {
        kind,
        status: 'ACTIVE',
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
    });
    return row ? toRate(row) : null;
  }

  /** The rates a new company-managed Ekub's members agree to. */
  async forCompanyEkub(db: Tx | PrismaService = this.prisma): Promise<PlatformFees> {
    const [payoutServiceFee, lateFeeShare, guaranteeFund] = await Promise.all([
      this.current('PAYOUT_SERVICE_FEE', db),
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
