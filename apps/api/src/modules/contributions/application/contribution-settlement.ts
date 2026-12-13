import { Injectable, OnModuleInit } from '@nestjs/common';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { AppError } from '../../../common/errors/app-error';
import { AuditService } from '../../audit/audit.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { SystemFlags } from '../../ledger/application/system-flags';
import { contributionReceived, lateFeeReceived, suspenseReceipt } from '../../ledger/domain/templates';
import {
  OutcomeContext,
  PaymentOutcomeHandler,
  SettlementRouter,
} from '../../payments/application/settlement-router';
import { PaymentsService } from '../../payments/application/payments.service';
import { ObligationSettlement } from './obligations';

/**
 * Custodial contributions (docs/07 §2.1): what a verified provider outcome does to the obligation,
 * the contribution record and the CUSTODY book. Runs inside the payment's transaction.
 */
@Injectable()
export class ContributionSettlement implements PaymentOutcomeHandler, OnModuleInit {
  constructor(
    private readonly router: SettlementRouter,
    private readonly obligations: ObligationSettlement,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
    private readonly flags: SystemFlags,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.router.register('CONTRIBUTION', this);
  }

  async succeeded({ tx, payment, provider, source }: OutcomeContext): Promise<void> {
    const ob = await this.obligations.lock(tx, payment.obligationId!);
    const groupId = ob.groupId;
    await this.ledger.ensureProviderAccounts(tx, provider.code, provider.id);
    await this.ledger.ensureGroupAccounts(tx, groupId, true);

    if (ob.status !== 'PROCESSING') {
      // The obligation was settled or waived meanwhile: real money with nowhere to go → suspense.
      await this.ledger.post(
        tx,
        suspenseReceipt({
          key: payment.id,
          sourceId: payment.id,
          provider: provider.code,
          amount: Money.ofSantim(payment.totalAmount),
          groupId,
          reason: 'OBLIGATION_NOT_PROCESSING',
        }),
        { type: 'SYSTEM' },
      );
      await this.payments.risk(tx, payment, 'PAYMENT_UNAPPLIED', 'HIGH', { obligationStatus: ob.status });
      return;
    }

    const principal = Money.ofSantim(ob.amountDue);
    const lateFee = Money.ofSantim(payment.amount).subtract(principal);
    const fee = Money.ofSantim(payment.customerFeeAmount);
    const posted = await this.ledger.post(
      tx,
      contributionReceived({
        paymentId: payment.id,
        provider: provider.code,
        groupId,
        amount: principal,
        fee,
      }),
      { type: 'SYSTEM' },
    );
    if (lateFee.isPositive()) {
      await this.ledger.post(
        tx,
        lateFeeReceived({ paymentId: payment.id, provider: provider.code, groupId, amount: lateFee }),
        { type: 'SYSTEM' },
      );
    }
    const paidAt = payment.verifiedAt ?? new Date();
    const contribution = await tx.contribution.create({
      data: {
        obligationId: ob.id,
        payerUserId: payment.payerUserId!,
        amount: payment.amount,
        evidenceClass: 'PROVIDER_VERIFIED',
        status: 'CONFIRMED',
        paymentTransactionId: payment.id,
        paidAt,
        confirmedAt: paidAt,
        ledgerTransactionId: posted.id,
      },
    });
    await this.obligations.settle(tx, ob, paidAt);
    await this.outbox.add(tx, {
      aggregateType: 'contribution',
      aggregateId: contribution.id,
      eventType: 'contribution.confirmed',
      payload: {
        obligationId: ob.id,
        groupId,
        payerUserId: payment.payerUserId,
        paymentId: payment.id,
        source,
      },
    });
    await this.audit.record(tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: 'contribution.confirmed',
      resourceType: 'contribution',
      resourceId: contribution.id,
      groupId,
      outcome: 'SUCCESS',
      changes: { paymentId: payment.id, evidenceClass: 'PROVIDER_VERIFIED', source },
    });
  }

  async failed({ tx, payment }: OutcomeContext, reason: 'FAILED' | 'EXPIRED' | 'REJECTED'): Promise<void> {
    const ob = await this.obligations.lock(tx, payment.obligationId!);
    await this.obligations.release(tx, ob, `PAYMENT_${reason}`);
    await this.outbox.add(tx, {
      aggregateType: 'obligation',
      aggregateId: ob.id,
      eventType: 'contribution.payment_failed',
      payload: { groupId: ob.groupId, payerUserId: payment.payerUserId, paymentId: payment.id, reason },
    });
  }

  /**
   * Amount mismatch keeps the obligation in PROCESSING (the money is in suspense until an operator
   * applies or refunds it); late success and contradictions leave the obligation as it is.
   */
  async needsReview({ tx, payment }: OutcomeContext, reason: string): Promise<void> {
    await this.outbox.add(tx, {
      aggregateType: 'payment',
      aggregateId: payment.id,
      eventType: 'payment.needs_review',
      payload: { paymentId: payment.id, obligationId: payment.obligationId, reason },
    });
  }

  /** Chargeback: reverse the contribution's journals; if the pool no longer holds them, escalate. */
  async reversed({ tx, payment }: OutcomeContext): Promise<void> {
    const contribution = await tx.contribution.findUnique({ where: { paymentTransactionId: payment.id } });
    if (!contribution || contribution.status !== 'CONFIRMED') return;
    const ob = await this.obligations.lock(tx, contribution.obligationId);
    try {
      const reversal = await this.ledger.reverse(
        tx,
        contribution.ledgerTransactionId!,
        'PROVIDER_CHARGEBACK',
        {
          type: 'SYSTEM',
        },
      );
      const lateFeeTxn = await tx.ledgerTransaction.findUnique({
        where: { idempotencyKey: `latefee:${payment.id}` },
      });
      if (lateFeeTxn) await this.ledger.reverse(tx, lateFeeTxn.id, 'PROVIDER_CHARGEBACK', { type: 'SYSTEM' });
      await tx.contribution.update({
        where: { id: contribution.id },
        data: { status: 'REVERSED', reversedAt: new Date(), reversalLedgerTxnId: reversal.id },
      });
      await this.obligations.reopen(tx, ob, 'PROVIDER_CHARGEBACK');
    } catch (err) {
      if (!(err instanceof AppError) || err.code !== 'LEDGER_INSUFFICIENT_BALANCE') throw err;
      // The pool was already paid out: a loss to recover by an approved adjustment.
      await this.flags.pausePayouts(tx, `chargeback on ${payment.reference} exceeds pool`);
    }
    await this.payments.risk(tx, payment, 'PAYMENT_CHARGEBACK', 'CRITICAL', {
      contributionId: contribution.id,
    });
  }
}
