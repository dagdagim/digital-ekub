import { Injectable } from '@nestjs/common';
import type { Payout, PayoutRequest, PayoutRequestStatus, PayoutStatus, Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import type { Tx } from '../../../common/persistence/prisma.service';
import { assertPayoutMove, assertRequestMove } from '../domain/payout-state';

/** Guarded, version-checked status changes for payout requests and attempts. */
@Injectable()
export class PayoutRecords {
  async lockRequest(tx: Tx, requestId: string): Promise<PayoutRequest> {
    await tx.$queryRaw`SELECT id FROM payout_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
    return tx.payoutRequest.findUniqueOrThrow({ where: { id: requestId } });
  }

  async lockPayout(tx: Tx, payoutId: string): Promise<Payout> {
    await tx.$queryRaw`SELECT id FROM payouts WHERE id = ${payoutId}::uuid FOR UPDATE`;
    return tx.payout.findUniqueOrThrow({ where: { id: payoutId } });
  }

  async moveRequest(
    tx: Tx,
    req: PayoutRequest,
    to: PayoutRequestStatus,
    data: Prisma.PayoutRequestUncheckedUpdateManyInput = {},
  ): Promise<void> {
    assertRequestMove(req.status, to);
    const res = await tx.payoutRequest.updateMany({
      where: { id: req.id, version: req.version },
      data: { ...data, status: to, version: { increment: 1 } },
    });
    if (res.count !== 1) throw new AppError('CONFLICT', 'Payout request changed concurrently');
  }

  async movePayout(
    tx: Tx,
    payout: Payout,
    to: PayoutStatus,
    data: Prisma.PayoutUncheckedUpdateManyInput = {},
  ): Promise<void> {
    assertPayoutMove(payout.status, to);
    const res = await tx.payout.updateMany({
      where: { id: payout.id, version: payout.version },
      data: { ...data, status: to, version: { increment: 1 } },
    });
    if (res.count !== 1) throw new AppError('CONFLICT', 'Payout changed concurrently');
  }
}
