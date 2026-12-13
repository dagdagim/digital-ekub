import { Injectable, Logger } from '@nestjs/common';
import type {
  PaymentProvider,
  PaymentStatus,
  PaymentTransaction,
  ReconciliationRecord,
  ReconciliationRun,
  ReconResolution,
  ReconResult,
} from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { isKnownPrismaError } from '../../ekub/application/groups.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { providerFee } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import type { ProviderStatus, StatementLine } from '../../payments/infrastructure/providers/provider.port';
import { ProviderRegistry } from '../../payments/infrastructure/providers/provider.registry';
import { AdjustmentLineInput, AdjustmentsService } from './adjustments.service';
import { closeReconRecord, RECON_RISK_TYPE } from './recon-records';

const ADDIS_OFFSET_MS = 3 * 3_600_000;

const INTERNAL_FOR: Record<ProviderStatus, PaymentStatus | null> = {
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
  REVERSED: 'REVERSED',
  PENDING: 'PENDING_PROVIDER',
  UNKNOWN: null,
};

/** The previous Addis Ababa calendar day (UTC+3, no DST) as a UTC interval. */
export function previousAddisDay(now: Date): { start: Date; end: Date } {
  const local = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const todayStart =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - ADDIS_OFFSET_MS;
  return { start: new Date(todayStart - 86_400_000), end: new Date(todayStart - 1) };
}

/**
 * Provider reconciliation (docs/08 §9): statement lines are matched against our payments; every
 * mismatch becomes an UNRESOLVED record plus a risk event that blocks the affected group's payouts.
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger('Reconciliation');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly registry: ProviderRegistry,
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly adjustments: AdjustmentsService,
    private readonly audit: AuditService,
  ) {}

  /** Idempotent per (provider, period): a second run of the same period returns the first. */
  async run(
    providerCode: string,
    period: { start: Date; end: Date },
    actor: Principal | null,
    client?: ClientInfo,
  ) {
    if (!(period.end.getTime() > period.start.getTime())) {
      throw new AppError('VALIDATION_FAILED', 'periodEnd must be after periodStart');
    }
    const provider = await this.registry.forEvents(providerCode);
    if (!provider?.adapter.fetchStatement)
      throw new AppError('PROVIDER_UNAVAILABLE', 'No statement source for this provider');
    let run: ReconciliationRun;
    try {
      run = await this.prisma.reconciliationRun.create({
        data: {
          providerId: provider.row.id,
          periodStart: period.start,
          periodEnd: period.end,
          status: 'RUNNING',
        },
      });
    } catch (err) {
      if (!isKnownPrismaError(err, 'P2002')) throw err;
      const existing = await this.prisma.reconciliationRun.findFirstOrThrow({
        where: { providerId: provider.row.id, periodStart: period.start, periodEnd: period.end },
      });
      return this.runView(existing);
    }
    try {
      const lines = await provider.adapter.fetchStatement(period);
      await this.prisma.inTransaction(async (tx) => {
        const totals = await this.classify(tx, run, provider.row, lines, period);
        await tx.reconciliationRun.update({
          where: { id: run.id },
          data: { status: 'COMPLETED', finishedAt: this.clock.now(), totals },
        });
        await this.audit.record(tx, {
          actorType: actor ? 'STAFF' : 'SYSTEM',
          actorId: actor?.userId ?? null,
          action: 'reconciliation.run_completed',
          resourceType: 'reconciliation_run',
          resourceId: run.id,
          outcome: 'SUCCESS',
          changes: {
            provider: providerCode,
            periodStart: period.start.toISOString(),
            periodEnd: period.end.toISOString(),
            totals,
          },
          ...(client ? clientAudit(client) : {}),
        });
      });
    } catch (err) {
      await this.prisma.reconciliationRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', finishedAt: this.clock.now() },
      });
      throw err;
    }
    return this.runView(await this.prisma.reconciliationRun.findUniqueOrThrow({ where: { id: run.id } }));
  }

  /** 02:00 Addis: yesterday, for every provider with a statement source. */
  async daily(): Promise<number> {
    const period = previousAddisDay(this.clock.now());
    let runs = 0;
    for (const p of await this.registry.withStatements()) {
      try {
        await this.run(p.row.code, period, null);
        runs++;
      } catch (err) {
        this.logger.error(
          { provider: p.row.code, err: (err as Error).message },
          'daily reconciliation failed',
        );
      }
    }
    return runs;
  }

  private async classify(
    tx: Tx,
    run: ReconciliationRun,
    provider: PaymentProvider,
    lines: StatementLine[],
    period: { start: Date; end: Date },
  ): Promise<Record<string, { count: number; amount: string }>> {
    const totals: Record<string, { count: number; amount: bigint }> = {};
    const tally = (r: ReconResult, amount: bigint) => {
      const t = (totals[r] ??= { count: 0, amount: 0n });
      t.count++;
      t.amount += amount;
    };
    const seen = new Set<string>();
    const matched = new Set<string>();
    await this.ledger.ensureProviderAccounts(tx, provider.code, provider.id);

    for (const line of lines) {
      let payment: PaymentTransaction | null = null;
      let result: ReconResult;
      if (seen.has(line.providerReference)) {
        result = 'DUPLICATE';
      } else {
        seen.add(line.providerReference);
        payment = await tx.paymentTransaction.findFirst({
          where: {
            providerId: provider.id,
            OR: [
              { providerReference: line.providerReference },
              ...(line.reference ? [{ reference: line.reference }] : []),
            ],
          },
        });
        if (!payment) result = 'MISSING_INTERNAL';
        else {
          matched.add(payment.id);
          if (payment.totalAmount !== line.amountSantim) result = 'AMOUNT_MISMATCH';
          else if (payment.status !== INTERNAL_FOR[line.status]) result = 'STATUS_MISMATCH';
          else result = 'MATCHED';
        }
      }
      const record = await this.record(tx, run, provider, result, {
        providerReference: line.providerReference,
        payment,
        providerAmount: line.amountSantim,
        providerStatus: line.status,
      });
      tally(result, line.amountSantim);
      if (result === 'MATCHED' && line.feeSantim > 0n) {
        await this.ledger.post(
          tx,
          providerFee({
            reconRecordId: record.id,
            provider: provider.code,
            amount: Money.ofSantim(line.feeSantim),
          }),
          { type: 'SYSTEM' },
        );
      }
    }

    // Successes we hold that the provider does not show.
    const unseen = await tx.paymentTransaction.findMany({
      where: {
        providerId: provider.id,
        status: 'SUCCEEDED',
        verifiedAt: { gte: period.start, lte: period.end },
        ...(matched.size ? { id: { notIn: [...matched] } } : {}),
      },
    });
    for (const payment of unseen) {
      await this.record(tx, run, provider, 'MISSING_AT_PROVIDER', {
        providerReference: payment.providerReference,
        payment,
        providerAmount: null,
        providerStatus: null,
      });
      tally('MISSING_AT_PROVIDER', payment.totalAmount);
    }
    return Object.fromEntries(
      Object.entries(totals).map(([k, v]) => [
        k,
        { count: v.count, amount: Money.ofSantim(v.amount).toDecimalString() },
      ]),
    );
  }

  private async record(
    tx: Tx,
    run: ReconciliationRun,
    provider: PaymentProvider,
    result: ReconResult,
    d: {
      providerReference: string | null;
      payment: PaymentTransaction | null;
      providerAmount: bigint | null;
      providerStatus: string | null;
    },
  ): Promise<ReconciliationRecord> {
    const matched = result === 'MATCHED';
    const record = await tx.reconciliationRecord.create({
      data: {
        runId: run.id,
        providerId: provider.id,
        providerReference: d.providerReference,
        paymentTransactionId: d.payment?.id ?? null,
        providerAmount: d.providerAmount,
        internalAmount: d.payment?.totalAmount ?? null,
        providerStatus: d.providerStatus,
        internalStatus: d.payment?.status ?? null,
        result,
        resolution: matched ? 'RESOLVED_NO_ACTION' : 'UNRESOLVED',
        resolvedAt: matched ? this.clock.now() : null,
      },
    });
    if (!matched) {
      // The hold applies to the group whose pool the payment touches (PAY-07).
      const groupId = d.payment ? await this.payments.groupOf(tx, d.payment.id) : null;
      await tx.riskEvent.create({
        data: {
          type: RECON_RISK_TYPE,
          severity: 'HIGH',
          isBlocking: groupId !== null,
          groupId,
          details: { reconRecordId: record.id, runId: run.id, result, provider: provider.code },
        },
      });
    }
    return record;
  }

  async resolve(
    staff: Principal,
    recordId: string,
    input: {
      resolution: 'NO_ACTION' | 'ESCALATE' | 'ADJUST';
      note: string;
      adjustment?: {
        book: 'CUSTODY' | 'TRACKING';
        groupId?: string;
        description: string;
        lines: AdjustmentLineInput[];
      };
    },
    client: ClientInfo,
  ) {
    let approvalId: string | null = null;
    await this.prisma.inTransaction(async (tx) => {
      const record = await tx.reconciliationRecord.findUnique({ where: { id: recordId } });
      if (!record) throw new AppError('NOT_FOUND');
      if (record.resolution !== 'UNRESOLVED' && record.resolution !== 'ESCALATED')
        throw new AppError('RECON_RECORD_RESOLVED');
      if (input.resolution === 'NO_ACTION') {
        await closeReconRecord(tx, recordId, 'RESOLVED_NO_ACTION', staff.userId, input.note);
      } else if (input.resolution === 'ESCALATE') {
        await tx.reconciliationRecord.update({
          where: { id: recordId },
          data: { resolution: 'ESCALATED', resolutionNote: input.note.slice(0, 1000) },
        });
      } else {
        if (!input.adjustment) {
          throw new AppError('VALIDATION_FAILED', 'An adjustment needs journal lines', {}, [
            { field: 'adjustment', code: 'REQUIRED' },
          ]);
        }
        // Money moves only through an approved LEDGER_ADJUSTMENT (docs/08 §9.6).
        const approval = await this.adjustments.requestInTx(tx, staff.userId, {
          ...input.adjustment,
          reason: input.note,
          reconRecordId: recordId,
        });
        approvalId = approval.id;
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: `reconciliation.record_${input.resolution.toLowerCase()}`,
        resourceType: 'reconciliation_record',
        resourceId: recordId,
        outcome: 'SUCCESS',
        reason: input.note,
        changes: { approvalId },
        ...clientAudit(client),
      });
    });
    return { record: await this.getRecord(recordId), approvalId };
  }

  // ---------------------------------------------------------------- reads

  async listRuns(q: { limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.reconciliationRun.findMany({
      where: cursor ? { id: { lt: cursor.id } } : {},
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.runView(r),
      (r) => ({ id: r.id }),
    );
  }

  async listRecords(q: {
    runId?: string;
    result?: ReconResult;
    resolution?: ReconResolution;
    limit: number;
    cursor?: string;
  }) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.reconciliationRecord.findMany({
      where: {
        ...(q.runId ? { runId: q.runId } : {}),
        ...(q.result ? { result: q.result } : {}),
        ...(q.resolution ? { resolution: q.resolution } : {}),
        ...(cursor ? { id: { lt: cursor.id } } : {}),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.recordView(r),
      (r) => ({ id: r.id }),
    );
  }

  async getRecord(id: string) {
    const r = await this.prisma.reconciliationRecord.findUnique({ where: { id } });
    if (!r) throw new AppError('NOT_FOUND');
    return this.recordView(r);
  }

  private runView(r: ReconciliationRun) {
    return {
      id: r.id,
      providerId: r.providerId,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      status: r.status,
      totals: r.totals,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
    };
  }

  private recordView(r: ReconciliationRecord) {
    const money = (v: bigint | null) => (v === null ? null : Money.ofSantim(v).toJSON());
    return {
      id: r.id,
      runId: r.runId,
      providerReference: r.providerReference,
      paymentTransactionId: r.paymentTransactionId,
      providerAmount: money(r.providerAmount),
      internalAmount: money(r.internalAmount),
      providerStatus: r.providerStatus,
      internalStatus: r.internalStatus,
      result: r.result,
      resolution: r.resolution,
      resolvedById: r.resolvedById,
      resolvedAt: r.resolvedAt,
      resolutionNote: r.resolutionNote,
      adjustmentLedgerTxnId: r.adjustmentLedgerTxnId,
      createdAt: r.createdAt,
    };
  }
}
