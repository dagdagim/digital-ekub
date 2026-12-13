import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';

export const PAYOUTS_PAUSED_KEY = 'payouts.paused';

/**
 * Operational switches kept in `system_config` (docs/08 §7). The integrity and reconciliation
 * jobs pause payouts automatically; resuming is a sensitive config change made by staff.
 */
@Injectable()
export class SystemFlags {
  constructor(private readonly prisma: PrismaService) {}

  async payoutsPaused(
    db: Tx | PrismaService = this.prisma,
  ): Promise<{ paused: boolean; reason: string | null }> {
    const row = await db.systemConfig.findUnique({ where: { key: PAYOUTS_PAUSED_KEY } });
    const value = (row?.value ?? null) as { paused?: unknown; reason?: unknown } | null;
    return {
      paused: value?.paused === true,
      reason: typeof value?.reason === 'string' ? value.reason : null,
    };
  }

  async pausePayouts(db: Tx | PrismaService, reason: string): Promise<void> {
    const value = { paused: true, reason, at: new Date().toISOString() } as Prisma.InputJsonValue;
    await db.systemConfig.upsert({
      where: { key: PAYOUTS_PAUSED_KEY },
      create: {
        key: PAYOUTS_PAUSED_KEY,
        value,
        description: 'Set by integrity/reconciliation jobs; resume is a sensitive change',
        isSensitive: true,
      },
      update: { value, version: { increment: 1 } },
    });
  }

  async resumePayouts(db: Tx | PrismaService, staffId: string): Promise<void> {
    await db.systemConfig.upsert({
      where: { key: PAYOUTS_PAUSED_KEY },
      create: { key: PAYOUTS_PAUSED_KEY, value: { paused: false }, isSensitive: true, updatedById: staffId },
      update: { value: { paused: false }, updatedById: staffId, version: { increment: 1 } },
    });
  }
}
