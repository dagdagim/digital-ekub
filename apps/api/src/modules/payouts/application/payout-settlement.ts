import { Injectable, OnModuleInit } from '@nestjs/common';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { payoutReleased, payoutSettled } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import {
  OutcomeContext,
  PaymentOutcomeHandler,
  SettlementRouter,
} from '../../payments/application/settlement-router';
import { PayoutRecords } from './payout-records';
import { RoundProgress } from './round-progress';

/**
 * Custodial payouts (docs/07 §4.2): what verified disbursement evidence does to the attempt, the
 * request, the round and the CUSTODY book. CONFIRMED only ever comes from here.
 */
@Injectable()
export class PayoutSettlement implements PaymentOutcomeHandler, OnModuleInit {
  constructor(
    private readonly router: SettlementRouter,
    private readonly records: PayoutRecords,
    private readonly rounds: RoundProgress,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.router.register('PAYOUT', this);
  }

  private async context(ctx: OutcomeContext) {
    const found = await ctx.tx.payout.findUniqueOrThrow({ where: { paymentTransactionId: ctx.payment.id } });
    const request = await this.records.lockRequest(ctx.tx, found.payoutRequestId);
    const payout = await this.records.lockPayout(ctx.tx, found.id);
    return { payout, request, amount: Money.ofSantim(payout.amount) };
  }

  async succeeded(ctx: OutcomeContext): Promise<void> {
    const { tx, provider } = ctx;
    const { payout, request, amount } = await this.context(ctx);
    if (payout.status === 'CONFIRMED') return;
    const settle = await this.ledger.post(
      tx,
      payoutSettled({ payoutId: payout.id, provider: provider.code, groupId: request.groupId, amount }),
      { type: 'SYSTEM' },
    );
    await this.records.movePayout(tx, payout, 'CONFIRMED', {
      confirmedAt: this.clock.now(),
      settleLedgerTxnId: settle.id,
    });
    await this.records.moveRequest(tx, request, 'COMPLETED');
    await this.rounds.completeById(tx, request.roundId);
    await this.event(ctx, 'payout.confirmed', payout.id, request);
  }

  async failed(ctx: OutcomeContext, reason: 'FAILED' | 'EXPIRED' | 'REJECTED'): Promise<void> {
    const { tx, provider } = ctx;
    const { payout, request, amount } = await this.context(ctx);
    if (payout.status === 'FAILED') return;
    const release = await this.ledger.post(
      tx,
      payoutReleased({ payoutId: payout.id, provider: provider.code, groupId: request.groupId, amount }),
      { type: 'SYSTEM' },
    );
    await this.records.movePayout(tx, payout, 'FAILED', {
      failedAt: this.clock.now(),
      failureCode: `PROVIDER_${reason}`,
      releaseLedgerTxnId: release.id,
    });
    await this.records.moveRequest(tx, request, 'FAILED', {
      decisionNote: `Provider confirmed non-payment (${reason})`,
    });
    await this.rounds.backToPending(tx, request.roundId);
    await this.event(ctx, 'payout.failed', payout.id, request, { reason });
  }

  /** Amount mismatch or contradicting evidence: the reservation stays until a person decides. */
  async needsReview(ctx: OutcomeContext, reason: string): Promise<void> {
    const { payout, request } = await this.context(ctx);
    if (payout.status === 'QUEUED' || payout.status === 'SUBMITTED') {
      await this.records.movePayout(ctx.tx, payout, 'NEEDS_REVIEW', { failureCode: reason.slice(0, 64) });
    }
    await this.payments.risk(ctx.tx, ctx.payment, 'PAYOUT_NEEDS_REVIEW', 'HIGH', {
      payoutId: payout.id,
      reason,
    });
    await this.event(ctx, 'payout.needs_review', payout.id, request, { reason });
  }

  /** Provider returned a confirmed disbursement: back to the pool, round reopened (docs/07 §4.4). */
  async reversed(ctx: OutcomeContext): Promise<void> {
    const { tx, provider } = ctx;
    const { payout, request, amount } = await this.context(ctx);
    if (payout.status !== 'CONFIRMED') return;
    await this.ledger.reverse(tx, payout.settleLedgerTxnId!, 'PROVIDER_REVERSED_DISBURSEMENT', {
      type: 'SYSTEM',
    });
    const release = await this.ledger.post(
      tx,
      payoutReleased({ payoutId: payout.id, provider: provider.code, groupId: request.groupId, amount }),
      { type: 'SYSTEM' },
    );
    await this.records.movePayout(tx, payout, 'REVERSED', { releaseLedgerTxnId: release.id });
    await this.records.moveRequest(tx, request, 'FAILED', {
      decisionNote: 'Disbursement reversed by the provider',
    });
    await this.rounds.reopen(tx, request.roundId);
    await this.event(ctx, 'payout.reversed', payout.id, request);
  }

  private async event(
    ctx: OutcomeContext,
    eventType: string,
    payoutId: string,
    request: { id: string; groupId: string; roundId: string; recipientMembershipId: string },
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    await this.outbox.add(ctx.tx, {
      aggregateType: 'payout',
      aggregateId: payoutId,
      eventType,
      payload: {
        payoutRequestId: request.id,
        groupId: request.groupId,
        roundId: request.roundId,
        recipientUserId: ctx.payment.payeeUserId,
        ...extra,
      },
    });
    await this.audit.record(ctx.tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: eventType,
      resourceType: 'payout',
      resourceId: payoutId,
      groupId: request.groupId,
      outcome: 'SUCCESS',
      changes: { paymentId: ctx.payment.id, source: ctx.source, ...extra },
    });
  }
}
