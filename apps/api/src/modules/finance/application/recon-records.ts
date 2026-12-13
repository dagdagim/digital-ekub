import type { ReconResolution } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import type { Tx } from '../../../common/persistence/prisma.service';

export const RECON_RISK_TYPE = 'RECONCILIATION_MISMATCH';

/** Closes a reconciliation record and the payout hold its risk event placed on the group. */
export async function closeReconRecord(
  tx: Tx,
  recordId: string,
  resolution: Exclude<ReconResolution, 'UNRESOLVED' | 'ESCALATED'>,
  staffId: string,
  note: string,
  adjustmentLedgerTxnId?: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM reconciliation_records WHERE id = ${recordId}::uuid FOR UPDATE`;
  const record = await tx.reconciliationRecord.findUnique({ where: { id: recordId } });
  if (!record) throw new AppError('NOT_FOUND');
  if (record.resolution !== 'UNRESOLVED' && record.resolution !== 'ESCALATED')
    throw new AppError('RECON_RECORD_RESOLVED');
  const now = new Date();
  await tx.reconciliationRecord.update({
    where: { id: recordId },
    data: {
      resolution,
      resolvedById: staffId,
      resolvedAt: now,
      resolutionNote: note.slice(0, 1000),
      adjustmentLedgerTxnId: adjustmentLedgerTxnId ?? null,
    },
  });
  await tx.riskEvent.updateMany({
    where: {
      type: RECON_RISK_TYPE,
      status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      details: { path: ['reconRecordId'], equals: recordId },
    },
    data: {
      status: 'ACTIONED',
      reviewedById: staffId,
      reviewedAt: now,
      actionTaken: `Reconciliation ${resolution}`.slice(0, 500),
    },
  });
}
