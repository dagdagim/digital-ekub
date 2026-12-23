import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { FieldCipher } from '../../../common/security/field-cipher';
import { addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import { lockGroupRow } from '../../ekub/application/group-access';
import { LedgerService } from '../../ledger/application/ledger.service';
import { SystemFlags } from '../../ledger/application/system-flags';
import { payoutReserved } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import { ProviderRegistry } from '../../payments/infrastructure/providers/provider.registry';
import { payoutAad } from '../../users/application/payout-accounts.service';
import { eligible, failedChecks } from '../domain/eligibility';
import { PayoutEligibility } from './eligibility.service';
import { PayoutRecords } from './payout-records';
import { RoundProgress } from './round-progress';

const BATCH = 100;
/** Poll interval by attempt age: 1, 2, 5, 10 min, then every 30 min. */
function pollSeconds(ageMs: number): number {
  const min = ageMs / 60_000;
  if (min < 3) return 60;
  if (min < 10) return 120;
  if (min < 30) return 300;
  if (min < 120) return 600;
  return 1_800;
}

export const executeJobId = (requestId: string) => `payout-exec-${requestId}`;

/**
 * Executes approved custodial payouts (docs/07 §4.2): reserve in the ledger, then submit to the
 * provider. A disbursement whose outcome is unknown is never resent; only queried.
 */
@Injectable()
export class PayoutExecution {
  private readonly logger = new Logger('PayoutExecution');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly eligibility: PayoutEligibility,
    private readonly records: PayoutRecords,
    private readonly rounds: RoundProgress,
    private readonly ledger: LedgerService,
    private readonly flags: SystemFlags,
    private readonly payments: PaymentsService,
    private readonly registry: ProviderRegistry,
    private readonly cipher: FieldCipher,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    @InjectQueue(Queues.PAYOUTS) private readonly queue: Queue,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  async enqueue(requestId: string): Promise<void> {
    await this.queue.add(
      'execute',
      { requestId },
      {
        jobId: executeJobId(requestId),
        attempts: 5,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
      },
    );
  }

  /** payouts.execute: idempotent; a replayed job or a second worker finds the attempt already made. */
  async execute(requestId: string): Promise<'SUBMITTED' | 'SKIPPED' | 'INELIGIBLE' | 'PAUSED'> {
    const prepared = await this.prisma.inTransaction(async (tx) => {
      const found = await tx.payoutRequest.findUnique({
        where: { id: requestId },
        select: { groupId: true, group: { select: { operatingMode: true } } },
      });
      // Only custodial payouts go out through a provider; tracking and company payouts are sent
      // by a person and recorded, never executed here.
      if (!found || found.group.operatingMode === 'TRACKING') return { state: 'SKIPPED' as const };
      await lockGroupRow(tx, found.groupId);
      const req = await this.records.lockRequest(tx, requestId);
      if (req.status !== 'APPROVED') return { state: 'SKIPPED' as const };
      if ((await this.flags.payoutsPaused(tx)).paused) return { state: 'PAUSED' as const };

      const ev = await this.eligibility.evaluate(tx, req.roundId);
      const account = req.payoutAccountId
        ? await tx.payoutAccount.findUnique({ where: { id: req.payoutAccountId } })
        : null;
      const sameAmount = ev.amount.santim === req.amount;
      if (!eligible(ev.checks) || !sameAmount || !account || account.status !== 'ACTIVE') {
        const reasons = [...failedChecks(ev.checks), ...(sameAmount ? [] : ['AMOUNT_CHANGED'])];
        await this.records.moveRequest(tx, req, 'FAILED', {
          decisionNote: `No longer eligible at execution: ${reasons.join(', ') || 'PAYOUT_ACCOUNT_INACTIVE'}`,
        });
        await this.outbox.add(tx, {
          aggregateType: 'payout_request',
          aggregateId: req.id,
          eventType: 'payout.failed',
          payload: { payoutRequestId: req.id, groupId: req.groupId, reasons },
        });
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          actorId: null,
          action: 'payout.execution_refused',
          resourceType: 'payout_request',
          resourceId: req.id,
          groupId: req.groupId,
          outcome: 'DENIED',
          changes: { reasons },
        });
        return { state: 'INELIGIBLE' as const };
      }

      const provider = await this.registry.disbursementProviderFor(account.providerCode, tx);
      await this.ledger.ensureProviderAccounts(tx, provider.row.code, provider.row.id);
      const attemptNumber = (await tx.payout.count({ where: { payoutRequestId: req.id } })) + 1;
      const amount = Money.ofSantim(req.amount);
      const payment = await this.payments.create(tx, {
        direction: 'DISBURSEMENT',
        purpose: 'PAYOUT',
        provider: provider.row,
        amount,
        payeeUserId: ev.recipient!.userId,
        idempotencyScope: 'payout',
        idempotencyKey: `${req.id}:${attemptNumber}`,
      });
      const payout = await tx.payout.create({
        data: {
          payoutRequestId: req.id,
          attemptNumber,
          status: 'QUEUED',
          amount: req.amount,
          paymentTransactionId: payment.id,
        },
      });
      // The reservation makes the pool unable to fund anything else (LED-06, PO-04).
      const reserve = await this.ledger.post(
        tx,
        payoutReserved({ payoutId: payout.id, provider: provider.row.code, groupId: req.groupId, amount }),
        { type: 'SYSTEM' },
      );
      await tx.payout.update({ where: { id: payout.id }, data: { reserveLedgerTxnId: reserve.id } });
      await this.records.moveRequest(tx, req, 'EXECUTING');
      await tx.round.update({ where: { id: req.roundId }, data: { payoutAmount: req.amount } });
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        actorId: null,
        action: 'payout.reserved',
        resourceType: 'payout',
        resourceId: payout.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        changes: { paymentId: payment.id, attemptNumber, provider: provider.row.code },
      });
      return { state: 'RESERVED' as const, payoutId: payout.id };
    });
    if (prepared.state !== 'RESERVED') return prepared.state;
    await this.submit(prepared.payoutId);
    return 'SUBMITTED';
  }

  /** Sends a QUEUED attempt. Safe to repeat while QUEUED: our reference is the provider's idempotency key. */
  async submit(payoutId: string): Promise<void> {
    const payout = await this.prisma.payout.findUniqueOrThrow({
      where: { id: payoutId },
      include: { payoutRequest: { include: { payoutAccount: true, group: { select: { name: true } } } } },
    });
    if (payout.status !== 'QUEUED' || !payout.paymentTransactionId) return;
    const account = payout.payoutRequest.payoutAccount!;
    const res = await this.payments.initiateOutbound(payout.paymentTransactionId, (adapter, payment) =>
      adapter.initiateDisbursement({
        reference: payment.reference,
        amountSantim: payment.totalAmount,
        currency: 'ETB',
        recipient: {
          accountIdentifier: this.cipher.decrypt(account.accountIdentifierEnc, payoutAad(account.userId)),
          accountHolderName: account.accountHolderName,
          providerCode: account.providerCode,
        },
        description: `Ekub payout · ${payout.payoutRequest.group.name}`.slice(0, 100),
      }),
    );
    if (res.outcome !== 'SUBMITTED' && res.outcome !== 'UNCONFIRMED') return; // REJECTED handled by settlement
    await this.prisma.inTransaction(async (tx) => {
      await lockGroupRow(tx, payout.payoutRequest.groupId);
      const current = await this.records.lockPayout(tx, payoutId);
      if (current.status !== 'QUEUED') return; // evidence already arrived
      await this.records.movePayout(tx, current, 'SUBMITTED', { submittedAt: this.clock.now() });
      await this.rounds.inProgress(tx, payout.payoutRequest.roundId);
      await this.outbox.add(tx, {
        aggregateType: 'payout',
        aggregateId: payoutId,
        eventType: 'payout.submitted',
        payload: {
          payoutRequestId: payout.payoutRequestId,
          groupId: payout.payoutRequest.groupId,
          outcome: res.outcome,
        },
      });
    });
  }

  /** payouts.poll-submitted: provider status queries; past the SLA an attempt needs a person. */
  async pollSubmitted(): Promise<{ polled: number; flagged: number }> {
    const now = this.clock.now();
    const open = await this.prisma.payout.findMany({
      where: {
        status: { in: ['SUBMITTED', 'NEEDS_REVIEW'] },
        paymentTransaction: { status: 'PENDING_PROVIDER' },
      },
      orderBy: { submittedAt: 'asc' },
      take: BATCH,
      include: { payoutRequest: { select: { groupId: true } } },
    });
    let polled = 0;
    let flagged = 0;
    for (const p of open) {
      const since = p.submittedAt ?? p.createdAt;
      const due = await this.redis.set(
        `payout-poll:${p.id}`,
        '1',
        'EX',
        pollSeconds(now.getTime() - since.getTime()),
        'NX',
      );
      if (due === 'OK') {
        try {
          await this.payments.verify(p.paymentTransactionId!, 'STATUS_POLL');
          polled++;
        } catch (err) {
          this.logger.warn({ payoutId: p.id, err: (err as Error).message }, 'payout status poll failed');
        }
      }
      if (
        p.status === 'SUBMITTED' &&
        addHours(since, this.config.get('PAYOUT_CONFIRMATION_SLA_HOURS')) <= now
      ) {
        flagged += await this.flagOverdue(p.id, p.payoutRequest.groupId);
      }
    }
    return { polled, flagged };
  }

  /** payouts.sweep: approvals whose job was lost, and attempts that could not be sent. */
  async sweep(): Promise<{ executed: number; resent: number }> {
    const cutoff = new Date(this.clock.now().getTime() - 30_000);
    const approved = await this.prisma.payoutRequest.findMany({
      where: {
        status: 'APPROVED',
        decidedAt: { lte: cutoff },
        group: { operatingMode: { not: 'TRACKING' } },
      },
      take: BATCH,
      select: { id: true },
    });
    let executed = 0;
    for (const r of approved) if ((await this.execute(r.id)) === 'SUBMITTED') executed++;
    const queued = await this.prisma.payout.findMany({
      where: { status: 'QUEUED', createdAt: { lte: cutoff }, paymentTransaction: { status: 'CREATED' } },
      take: BATCH,
      select: { id: true },
    });
    for (const p of queued) await this.submit(p.id);
    return { executed, resent: queued.length };
  }

  private async flagOverdue(payoutId: string, groupId: string): Promise<number> {
    return this.prisma.inTransaction(async (tx) => {
      await lockGroupRow(tx, groupId);
      const payout = await this.records.lockPayout(tx, payoutId);
      if (payout.status !== 'SUBMITTED') return 0;
      await this.records.movePayout(tx, payout, 'NEEDS_REVIEW', { failureCode: 'CONFIRMATION_SLA_EXCEEDED' });
      await tx.riskEvent.create({
        data: {
          type: 'PAYOUT_UNCONFIRMED_SLA',
          severity: 'HIGH',
          groupId,
          details: { payoutId, paymentId: payout.paymentTransactionId },
        },
      });
      await this.outbox.add(tx, {
        aggregateType: 'payout',
        aggregateId: payoutId,
        eventType: 'payout.needs_review',
        payload: { payoutId, groupId, reason: 'CONFIRMATION_SLA_EXCEEDED' },
      });
      return 1;
    });
  }
}
