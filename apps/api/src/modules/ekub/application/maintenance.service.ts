import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { PayoutAccountsService } from '../../users/application/payout-accounts.service';

/** Housekeeping ticks run by the maintenance worker. Each step is idempotent. */
@Injectable()
export class EkubMaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly payoutAccounts: PayoutAccountsService,
  ) {}

  async expireInvitations(): Promise<number> {
    const r = await this.prisma.invitation.updateMany({
      where: { status: 'PENDING', expiresAt: { lte: this.clock.now() } },
      data: { status: 'EXPIRED' },
    });
    return r.count;
  }

  async expireApplications(): Promise<number> {
    const r = await this.prisma.membershipApplication.updateMany({
      where: {
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] },
        expiresAt: { lte: this.clock.now() },
      },
      data: { status: 'EXPIRED', decisionReasonCode: 'APPLICATION_EXPIRED', waitlistPosition: null },
    });
    return r.count;
  }

  activatePayoutAccounts(): Promise<number> {
    return this.payoutAccounts.activateCooledDown();
  }
}
