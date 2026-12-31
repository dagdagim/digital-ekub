import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, LedgerBook } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { ObligationSettlement, PAYABLE } from '../../contributions/application/obligations';
import { LedgerService } from '../../ledger/application/ledger.service';
import { bookOf } from '../../ledger/domain/accounts';
import {
  imbalance,
  JournalLine,
  reconciliationAdjustment,
  suspenseResolution,
} from '../../ledger/domain/templates';
import { ACTIVE_PAYMENT } from '../../payments/domain/payment-state';
import { PaymentsService } from '../../payments/application/payments.service';
import { ApprovalsService } from './approvals.service';
import { closeReconRecord } from './recon-records';
import { RefundsService, SUSPENSE_REFUND } from './refunds.service';

export interface AdjustmentLineInput {
  accountCode: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
}

interface ManualPayload {
  kind: 'MANUAL';
  book: LedgerBook;
  groupId: string | null;
  description: string;
  lines: AdjustmentLineInput[];
  reconRecordId: string | null;
}

interface SuspensePayload {
  kind: 'SUSPENSE_APPLY';
  paymentId: string;
  groupId: string;
  amount: string;
}

/**
 * Ledger adjustments and payment resolutions (docs/08 §6, §9; docs/05 §12): every movement of money
 * a person decides goes through an approved LEDGER_ADJUSTMENT and is posted by its executor.
 */
@Injectable()
export class AdjustmentsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly approvals: ApprovalsService,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
    private readonly obligations: ObligationSettlement,
    private readonly refunds: RefundsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('LEDGER_ADJUSTMENT', { execute: (tx, a, by) => this.execute(tx, a, by) });
  }

  // ---------------------------------------------------------------- manual adjustments

  async request(
    staff: Principal,
    input: {
      book: LedgerBook;
      groupId?: string;
      description: string;
      reason: string;
      lines: AdjustmentLineInput[];
    },
    client: ClientInfo,
  ) {
    const id = await this.prisma.inTransaction(async (tx) => {
      const approval = await this.requestInTx(tx, staff.userId, input);
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'ledger.adjustment_requested',
        resourceType: 'approval_request',
        resourceId: approval.id,
        groupId: input.groupId ?? null,
        outcome: 'SUCCESS',
        reason: input.reason,
        ...clientAudit(client),
      });
      return approval.id;
    });
    return this.approvals.get(id, staff);
  }

  async requestInTx(
    tx: Tx,
    staffId: string,
    input: {
      book: LedgerBook;
      groupId?: string | null;
      description: string;
      reason: string;
      lines: AdjustmentLineInput[];
      reconRecordId?: string | null;
    },
  ): Promise<ApprovalRequest> {
    const lines = this.parseLines(input.lines);
    if (lines.length < 2 || imbalance(lines) !== 0n) {
      throw new AppError('LEDGER_INVALID_JOURNAL', 'An adjustment needs at least two balanced lines');
    }
    for (const l of lines) {
      const account = await tx.ledgerAccount.findUnique({ where: { code: l.accountCode } });
      if (!account || bookOf(l.accountCode) !== input.book) {
        throw new AppError('APPROVAL_PAYLOAD_INVALID', `Unknown account in ${input.book}: ${l.accountCode}`);
      }
    }
    const payload: ManualPayload = {
      kind: 'MANUAL',
      book: input.book,
      groupId: input.groupId ?? null,
      description: input.description,
      lines: lines.map((l) => ({
        accountCode: l.accountCode,
        direction: l.direction,
        amount: l.amount.toDecimalString(),
      })),
      reconRecordId: input.reconRecordId ?? null,
    };
    return this.approvals.create(tx, {
      type: 'LEDGER_ADJUSTMENT',
      targetType: input.reconRecordId ? 'reconciliation_record' : 'ledger',
      targetId: input.reconRecordId ?? null,
      payload: payload as unknown as Record<string, unknown>,
      reason: input.reason,
      requestedById: staffId,
    });
  }

  // ---------------------------------------------------------------- payment resolution

  /**
   * NEEDS_REVIEW payments (docs/05 §12): FAIL needs the provider to confirm the failure;
   * APPLY_SUSPENSE goes through approval; REFUND_SUSPENSE opens a refund for maker-checker.
   */
  async resolvePayment(
    staff: Principal,
    paymentId: string,
    input: { action: 'FAIL' | 'APPLY_SUSPENSE' | 'REFUND_SUSPENSE'; note: string },
    client: ClientInfo,
  ) {
    const found = await this.prisma.paymentTransaction.findUnique({
      where: { id: paymentId },
      include: { provider: true },
    });
    if (!found) throw new AppError('NOT_FOUND');
    if (found.status !== 'NEEDS_REVIEW') throw new AppError('PAYMENT_NOT_RESOLVABLE');
    const evidence = input.action === 'FAIL' ? await this.payments.queryProvider(found) : null;

    let outcome: Record<string, unknown> = {};
    await this.prisma.inTransaction(async (tx) => {
      const payment = await this.payments.lockPayment(tx, paymentId);
      if (payment.status !== 'NEEDS_REVIEW') throw new AppError('PAYMENT_NOT_RESOLVABLE');
      const suspense = await this.suspenseOf(tx, payment.id);
      const pending = await tx.approvalRequest.count({
        where: { targetType: 'payment', targetId: payment.id, status: 'PENDING' },
      });
      const liveRefunds = await tx.refundRequest.count({
        where: {
          originalPaymentId: payment.id,
          reasonCode: SUSPENSE_REFUND,
          status: { notIn: ['REJECTED', 'FAILED'] },
        },
      });
      if (pending > 0 || liveRefunds > 0)
        throw new AppError('PAYMENT_NOT_RESOLVABLE', 'A resolution is already pending');

      if (input.action === 'FAIL') {
        if (!evidence || !['FAILED', 'EXPIRED'].includes(evidence.status) || suspense) {
          throw new AppError('PAYMENT_NOT_RESOLVABLE', 'The provider does not confirm a failure');
        }
        const provider = await tx.paymentProvider.findUniqueOrThrow({ where: { id: payment.providerId } });
        const moved = await this.payments.move(tx, payment, 'FAILED', 'STAFF', {
          data: {
            failureCode: `RESOLVED_${evidence.status}`,
            providerStatusRaw: evidence.rawStatus.slice(0, 100),
          },
          detail: { resolution: 'FAIL', note: input.note },
          actorId: staff.userId,
        });
        await this.payments
          .handlerFor(moved.purpose)
          .failed(
            { tx, payment: moved, provider, result: evidence, source: 'STAFF', actorId: staff.userId },
            'FAILED',
          );
        outcome = { status: 'FAILED' };
      } else {
        if (!suspense || payment.direction !== 'COLLECTION') {
          throw new AppError('PAYMENT_NOT_RESOLVABLE', 'No suspense is held for this payment');
        }
        if (input.action === 'APPLY_SUSPENSE') {
          const groupId = await this.payments.groupOf(tx, payment.id);
          if (payment.purpose !== 'CONTRIBUTION' || !payment.obligationId || !groupId) {
            throw new AppError('PAYMENT_NOT_RESOLVABLE', 'Only contribution payments can be applied');
          }
          const payload: SuspensePayload = {
            kind: 'SUSPENSE_APPLY',
            paymentId: payment.id,
            groupId,
            amount: suspense.toDecimalString(),
          };
          const approval = await this.approvals.create(tx, {
            type: 'LEDGER_ADJUSTMENT',
            targetType: 'payment',
            targetId: payment.id,
            payload: payload as unknown as Record<string, unknown>,
            reason: input.note,
            requestedById: staff.userId,
          });
          outcome = { approvalId: approval.id };
        } else {
          const refund = await this.refunds.createInTx(tx, {
            paymentId: payment.id,
            amount: suspense,
            reasonCode: SUSPENSE_REFUND,
            requestedById: staff.userId,
          });
          // The member owes the contribution again; the unapplied money goes back to them.
          if (payment.obligationId) {
            const ob = await this.obligations.lock(tx, payment.obligationId);
            if (ob.status === 'PROCESSING') await this.obligations.release(tx, ob, 'SUSPENSE_REFUNDED');
          }
          outcome = { refundId: refund.id };
        }
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: `payment.resolve_${input.action.toLowerCase()}`,
        resourceType: 'payment_transaction',
        resourceId: payment.id,
        outcome: 'SUCCESS',
        reason: input.note,
        changes: outcome,
        ...clientAudit(client),
      });
    });
    return { paymentId, action: input.action, ...outcome };
  }

  // ---------------------------------------------------------------- executor

  private async execute(
    tx: Tx,
    approval: ApprovalRequest,
    approverId: string,
  ): Promise<Record<string, unknown>> {
    const payload = approval.payload as unknown as ManualPayload | SuspensePayload;
    if (payload.kind === 'MANUAL') {
      const posted = await this.ledger.post(
        tx,
        reconciliationAdjustment({
          approvalId: approval.id,
          book: payload.book,
          groupId: payload.groupId,
          description: payload.description,
          lines: this.parseLines(payload.lines),
        }),
        { type: 'STAFF', id: approverId },
      );
      if (payload.reconRecordId) {
        await closeReconRecord(
          tx,
          payload.reconRecordId,
          'RESOLVED_ADJUSTED',
          approverId,
          approval.reason,
          posted.id,
        );
      }
      return { ledgerTransactionId: posted.id };
    }
    if (payload.kind === 'SUSPENSE_APPLY') return this.applySuspense(tx, approval, payload, approverId);
    throw new AppError('APPROVAL_PAYLOAD_INVALID');
  }

  /** Suspense → pool, a provider-verified contribution, and the obligation settled (template 8). */
  private async applySuspense(tx: Tx, approval: ApprovalRequest, p: SuspensePayload, approverId: string) {
    const payment = await this.payments.lockPayment(tx, p.paymentId);
    if (payment.status !== 'NEEDS_REVIEW' || !payment.obligationId)
      throw new AppError('PAYMENT_NOT_RESOLVABLE');
    let ob = await this.obligations.lock(tx, payment.obligationId);
    const competing = await tx.paymentTransaction.count({
      where: {
        obligationId: ob.id,
        id: { not: payment.id },
        status: { in: [...ACTIVE_PAYMENT, 'SUCCEEDED'] },
      },
    });
    if (competing > 0 || !(ob.status === 'PROCESSING' || PAYABLE.includes(ob.status))) {
      throw new AppError(
        'PAYMENT_NOT_RESOLVABLE',
        'The contribution is already paid or being paid; refund the suspense instead',
      );
    }
    const amount = Money.parse(p.amount);
    const posted = await this.ledger.post(
      tx,
      suspenseResolution({ approvalId: approval.id, groupId: p.groupId, amount }),
      { type: 'STAFF', id: approverId },
    );
    if (ob.status !== 'PROCESSING') {
      await this.obligations.toProcessing(tx, ob);
      ob = await this.obligations.lock(tx, ob.id);
    }
    const paidAt = payment.verifiedAt ?? new Date();
    const contribution = await tx.contribution.create({
      data: {
        obligationId: ob.id,
        payerUserId: payment.payerUserId!,
        amount: amount.santim,
        evidenceClass: 'PROVIDER_VERIFIED',
        status: 'CONFIRMED',
        paymentTransactionId: payment.id,
        paidAt,
        confirmedAt: paidAt,
        ledgerTransactionId: posted.id,
      },
    });
    await this.obligations.settle(tx, ob, paidAt);
    await this.payments.move(tx, payment, 'SUCCEEDED', 'STAFF', {
      detail: { resolution: 'APPLY_SUSPENSE', approvalId: approval.id },
      actorId: approverId,
    });
    await this.outbox.add(tx, {
      aggregateType: 'contribution',
      aggregateId: contribution.id,
      eventType: 'contribution.confirmed',
      payload: {
        contributionId: contribution.id,
        obligationId: ob.id,
        groupId: p.groupId,
        amount: amount.toJSON(),
      },
    });
    return { ledgerTransactionId: posted.id, contributionId: contribution.id };
  }

  private async suspenseOf(tx: Tx, paymentId: string): Promise<Money | null> {
    const held = await tx.ledgerTransaction.findUnique({
      where: { idempotencyKey: `suspense:${paymentId}` },
      include: { entries: true, reversedBy: true },
    });
    if (!held || held.reversedBy) return null;
    return Money.ofSantim(
      held.entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amount, 0n),
    );
  }

  private parseLines(lines: AdjustmentLineInput[]): JournalLine[] {
    return lines.map((l, i) => ({
      accountCode: l.accountCode,
      direction: l.direction,
      amount: Money.parse(l.amount, 'ETB', `lines[${i}].amount`),
    }));
  }
}
