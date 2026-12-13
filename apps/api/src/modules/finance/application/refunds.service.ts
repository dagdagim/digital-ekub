import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { PaymentTransaction, RefundRequest, RefundStatus } from '@prisma/client';
import type Redis from 'ioredis';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { LedgerService } from '../../ledger/application/ledger.service';
import { refundReserved, refundSettled } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import {
  OutcomeContext,
  PaymentOutcomeHandler,
  SettlementRouter,
} from '../../payments/application/settlement-router';
import { ProviderRejectedError } from '../../payments/infrastructure/providers/provider.port';
import { ProviderRegistry } from '../../payments/infrastructure/providers/provider.registry';

/** Refunds of money held in suspense (unattributable receipts) come from SUSPENSE, not a pool. */
export const SUSPENSE_REFUND = 'SUSPENSE_REFUND';
const LIVE: RefundStatus[] = ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'COMPLETED'];

type Source = { groupId: string } | 'SUSPENSE';

export interface NewRefund {
  paymentId: string;
  amount: Money;
  reasonCode: string;
  requestedById: string;
  contributionId?: string | null;
  disputeId?: string | null;
}

/**
 * Refunds (docs/07 §6, docs/08 template 9): maker-checker approval, a reservation from the pool or
 * suspense, a provider refund, and settlement or release only on verified provider evidence.
 */
@Injectable()
export class RefundsService implements PaymentOutcomeHandler, OnModuleInit {
  private readonly logger = new Logger('Refunds');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly registry: ProviderRegistry,
    private readonly payments: PaymentsService,
    private readonly router: SettlementRouter,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  onModuleInit(): void {
    this.router.register('REFUND', this);
  }

  // ---------------------------------------------------------------- requests

  async request(
    staff: Principal,
    input: {
      paymentId: string;
      amount: string;
      reasonCode: string;
      contributionId?: string;
      disputeId?: string;
    },
    client: ClientInfo,
  ) {
    const id = await this.prisma.inTransaction(async (tx) => {
      const refund = await this.createInTx(tx, {
        paymentId: input.paymentId,
        amount: Money.parse(input.amount, 'ETB', 'amount'),
        reasonCode: input.reasonCode,
        requestedById: staff.userId,
        contributionId: input.contributionId,
        disputeId: input.disputeId,
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'refund.requested',
        resourceType: 'refund_request',
        resourceId: refund.id,
        outcome: 'SUCCESS',
        changes: { paymentId: input.paymentId, amount: input.amount, reasonCode: input.reasonCode },
        ...clientAudit(client),
      });
      return refund.id;
    });
    return this.get(id);
  }

  /** Caller holds the original payment's lock order (group → payment). */
  async createInTx(tx: Tx, input: NewRefund): Promise<RefundRequest> {
    const payment = await this.payments.lockPayment(tx, input.paymentId);
    if (payment.direction !== 'COLLECTION' || !['SUCCEEDED', 'NEEDS_REVIEW'].includes(payment.status)) {
      throw new AppError('REFUND_STATE_INVALID', 'Only collected payments can be refunded');
    }
    const source = await this.sourceOf(tx, payment, input.reasonCode);
    const available = await this.available(tx, payment, source);
    if (!input.amount.isPositive() || input.amount.santim > available.santim) {
      throw new AppError('REFUND_EXCEEDS_AVAILABLE', undefined, { available: available.toJSON() });
    }
    const refund = await tx.refundRequest.create({
      data: {
        originalPaymentId: payment.id,
        contributionId: input.contributionId ?? null,
        disputeId: input.disputeId ?? null,
        requestedById: input.requestedById,
        amount: input.amount.santim,
        reasonCode: input.reasonCode.slice(0, 64),
      },
    });
    await this.outbox.add(tx, {
      aggregateType: 'refund',
      aggregateId: refund.id,
      eventType: 'refund.requested',
      payload: { refundId: refund.id, paymentId: payment.id, amount: input.amount.toJSON() },
    });
    return refund;
  }

  async approve(staff: Principal, refundId: string, note: string | undefined, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.refundRequest.findUnique({ where: { id: refundId } });
      if (!found) throw new AppError('NOT_FOUND');
      const original = await this.payments.lockPayment(tx, found.originalPaymentId);
      const refund = await this.lock(tx, refundId);
      if (!['REQUESTED', 'UNDER_REVIEW'].includes(refund.status)) throw new AppError('REFUND_STATE_INVALID');
      if (refund.requestedById === staff.userId) throw new AppError('MAKER_CHECKER_VIOLATION');
      const source = await this.sourceOf(tx, original, refund.reasonCode);
      const available = await this.available(tx, original, source, refund.id);
      const amount = Money.ofSantim(refund.amount);
      if (amount.santim > available.santim) {
        throw new AppError('REFUND_EXCEEDS_AVAILABLE', undefined, { available: available.toJSON() });
      }
      const providerRow = await tx.paymentProvider.findUniqueOrThrow({ where: { id: original.providerId } });
      const provider = await this.registry.get(providerRow.code, tx);
      if (!provider.row.supportsRefund)
        throw new AppError('PROVIDER_UNAVAILABLE', 'Provider does not support refunds');

      const payment = await this.payments.create(tx, {
        direction: 'DISBURSEMENT',
        purpose: 'REFUND',
        provider: provider.row,
        amount,
        payeeUserId: original.payerUserId,
        idempotencyScope: 'refund',
        idempotencyKey: refund.id,
      });
      await this.ledger.ensureProviderAccounts(tx, provider.row.code, provider.row.id);
      await this.ledger.post(
        tx,
        refundReserved({ refundId: refund.id, provider: provider.row.code, from: source, amount }),
        { type: 'STAFF', id: staff.userId },
      );
      await tx.refundRequest.update({
        where: { id: refund.id },
        data: {
          status: 'PROCESSING',
          reviewedById: staff.userId,
          decisionNote: note ?? null,
          refundPaymentTransactionId: payment.id,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'refund.approved',
        resourceType: 'refund_request',
        resourceId: refund.id,
        outcome: 'SUCCESS',
        changes: { paymentId: payment.id, source: source === 'SUSPENSE' ? 'SUSPENSE' : 'GROUP_POOL' },
        ...clientAudit(client),
      });
    });
    await this.submit(refundId);
    return this.get(refundId);
  }

  async reject(staff: Principal, refundId: string, note: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const refund = await this.lock(tx, refundId);
      if (!['REQUESTED', 'UNDER_REVIEW'].includes(refund.status)) throw new AppError('REFUND_STATE_INVALID');
      if (refund.requestedById === staff.userId) throw new AppError('MAKER_CHECKER_VIOLATION');
      await tx.refundRequest.update({
        where: { id: refundId },
        data: { status: 'REJECTED', reviewedById: staff.userId, decisionNote: note },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'refund.rejected',
        resourceType: 'refund_request',
        resourceId: refundId,
        outcome: 'SUCCESS',
        reason: note,
        ...clientAudit(client),
      });
    });
    return this.get(refundId);
  }

  /** Sends the provider refund (outside the DB transaction). Unknown outcomes are never resent. */
  async submit(refundId: string): Promise<string> {
    const refund = await this.prisma.refundRequest.findUniqueOrThrow({
      where: { id: refundId },
      include: { originalPayment: true },
    });
    if (!refund.refundPaymentTransactionId) return 'NOT_APPROVED';
    const original = refund.originalPayment;
    const res = await this.payments.initiateOutbound(
      refund.refundPaymentTransactionId,
      async (adapter, p) => {
        if (!adapter.refund)
          throw new ProviderRejectedError('REFUND_UNSUPPORTED', 'Provider has no refund API');
        return adapter.refund({
          reference: p.reference,
          originalReference: original.reference,
          originalProviderReference: original.providerReference,
          amountSantim: p.amount,
          currency: 'ETB',
        });
      },
    );
    return res.outcome;
  }

  /** Resends refunds that never left, and asks the provider about the ones in flight. */
  async sweep(): Promise<{ resent: number; polled: number }> {
    const rows = await this.prisma.refundRequest.findMany({
      where: { status: 'PROCESSING' },
      include: { refundPayment: { select: { id: true, status: true, createdAt: true } } },
      take: 100,
    });
    let resent = 0;
    let polled = 0;
    for (const r of rows) {
      const p = r.refundPayment;
      if (!p) continue;
      try {
        if (p.status === 'CREATED' && p.createdAt.getTime() < Date.now() - 30_000) {
          await this.submit(r.id);
          resent++;
        } else if (p.status === 'PENDING_PROVIDER') {
          const fresh = await this.redis.set(`refund-poll:${r.id}`, '1', 'EX', 55, 'NX');
          if (!fresh) continue;
          await this.payments.verify(p.id, 'STATUS_POLL');
          polled++;
        }
      } catch (err) {
        this.logger.warn({ refundId: r.id, err: (err as Error).message }, 'refund sweep failed');
      }
    }
    return { resent, polled };
  }

  // ---------------------------------------------------------------- reads

  async list(q: { status?: RefundStatus; limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.refundRequest.findMany({
      where: { ...(q.status ? { status: q.status } : {}), ...(cursor ? { id: { lt: cursor.id } } : {}) },
      include: { refundPayment: { select: { reference: true, status: true } } },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.view(r),
      (r) => ({ id: r.id }),
    );
  }

  async get(refundId: string) {
    const r = await this.prisma.refundRequest.findUnique({
      where: { id: refundId },
      include: { refundPayment: { select: { reference: true, status: true } } },
    });
    if (!r) throw new AppError('NOT_FOUND');
    return this.view(r);
  }

  // ---------------------------------------------------------------- provider evidence (REFUND)

  async succeeded(ctx: OutcomeContext): Promise<void> {
    const refund = await this.forPayment(ctx);
    if (refund.status === 'COMPLETED') return;
    const original = await ctx.tx.paymentTransaction.findUniqueOrThrow({
      where: { id: refund.originalPaymentId },
    });
    const source = await this.sourceOf(ctx.tx, original, refund.reasonCode);
    await this.ledger.post(
      ctx.tx,
      refundSettled({
        refundId: refund.id,
        provider: ctx.provider.code,
        amount: Money.ofSantim(refund.amount),
        groupId: source === 'SUSPENSE' ? null : source.groupId,
      }),
      { type: 'SYSTEM' },
    );
    await ctx.tx.refundRequest.update({ where: { id: refund.id }, data: { status: 'COMPLETED' } });
    await this.event(ctx, refund, 'refund.completed');
  }

  async failed(ctx: OutcomeContext, reason: 'FAILED' | 'EXPIRED' | 'REJECTED'): Promise<void> {
    const refund = await this.forPayment(ctx);
    if (refund.status === 'FAILED') return;
    await this.release(ctx.tx, refund.id, `Refund ${reason.toLowerCase()} at provider`);
    await ctx.tx.refundRequest.update({ where: { id: refund.id }, data: { status: 'FAILED' } });
    await this.event(ctx, refund, 'refund.failed', { reason });
  }

  async needsReview(ctx: OutcomeContext, reason: string): Promise<void> {
    const refund = await this.forPayment(ctx);
    await this.payments.risk(ctx.tx, ctx.payment, 'REFUND_NEEDS_REVIEW', 'HIGH', {
      refundId: refund.id,
      reason,
    });
    await this.event(ctx, refund, 'refund.needs_review', { reason });
  }

  /** The provider clawed a completed refund back: the money is ours again, so the reservation unwinds. */
  async reversed(ctx: OutcomeContext): Promise<void> {
    const refund = await this.forPayment(ctx);
    const settle = await ctx.tx.ledgerTransaction.findUnique({
      where: { idempotencyKey: `refund-settle:${refund.id}` },
    });
    if (settle)
      await this.ledger.reverse(ctx.tx, settle.id, 'Refund reversed by provider', { type: 'PROVIDER' });
    await this.release(ctx.tx, refund.id, 'Refund reversed by provider');
    await ctx.tx.refundRequest.update({ where: { id: refund.id }, data: { status: 'FAILED' } });
    await this.payments.risk(ctx.tx, ctx.payment, 'REFUND_REVERSED', 'CRITICAL', { refundId: refund.id });
    await this.event(ctx, refund, 'refund.reversed');
  }

  // ---------------------------------------------------------------- internals

  private async release(tx: Tx, refundId: string, reason: string): Promise<void> {
    const reserve = await tx.ledgerTransaction.findUnique({
      where: { idempotencyKey: `refund-reserve:${refundId}` },
    });
    if (reserve) await this.ledger.reverse(tx, reserve.id, reason, { type: 'SYSTEM' });
  }

  private async lock(tx: Tx, refundId: string): Promise<RefundRequest> {
    await tx.$queryRaw`SELECT id FROM refund_requests WHERE id = ${refundId}::uuid FOR UPDATE`;
    const r = await tx.refundRequest.findUnique({ where: { id: refundId } });
    if (!r) throw new AppError('NOT_FOUND');
    return r;
  }

  private async forPayment(ctx: OutcomeContext): Promise<RefundRequest> {
    const found = await ctx.tx.refundRequest.findUniqueOrThrow({
      where: { refundPaymentTransactionId: ctx.payment.id },
    });
    return this.lock(ctx.tx, found.id);
  }

  private async sourceOf(tx: Tx, payment: PaymentTransaction, reasonCode: string): Promise<Source> {
    if (reasonCode === SUSPENSE_REFUND) return 'SUSPENSE';
    const groupId = await this.payments.groupOf(tx, payment.id);
    if (!groupId)
      throw new AppError('REFUND_STATE_INVALID', 'Only contribution or suspense money can be refunded');
    return { groupId };
  }

  /** What is still refundable from this source for this payment (other live refunds deducted). */
  private async available(
    tx: Tx,
    payment: PaymentTransaction,
    source: Source,
    excludeId?: string,
  ): Promise<Money> {
    let base: bigint;
    if (source === 'SUSPENSE') {
      const held = await tx.ledgerTransaction.findUnique({
        where: { idempotencyKey: `suspense:${payment.id}` },
        include: { entries: true },
      });
      base = held
        ? held.entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amount, 0n)
        : 0n;
    } else {
      base = payment.amount;
    }
    const others = await tx.refundRequest.findMany({
      where: {
        originalPaymentId: payment.id,
        status: { in: LIVE },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        reasonCode: source === 'SUSPENSE' ? SUSPENSE_REFUND : { not: SUSPENSE_REFUND },
      },
      select: { amount: true },
    });
    const left = base - others.reduce((s, r) => s + r.amount, 0n);
    return Money.ofSantim(left > 0n ? left : 0n);
  }

  private async event(
    ctx: OutcomeContext,
    refund: RefundRequest,
    eventType: string,
    extra: Record<string, unknown> = {},
  ) {
    await this.outbox.add(ctx.tx, {
      aggregateType: 'refund',
      aggregateId: refund.id,
      eventType,
      payload: { refundId: refund.id, paymentId: ctx.payment.id, ...extra },
    });
    await this.audit.record(ctx.tx, {
      actorType: ctx.source === 'STAFF' ? 'STAFF' : 'SYSTEM',
      actorId: ctx.actorId ?? null,
      action: eventType,
      resourceType: 'refund_request',
      resourceId: refund.id,
      outcome: 'SUCCESS',
      changes: { paymentId: ctx.payment.id, source: ctx.source, ...extra },
    });
  }

  private view(r: RefundRequest & { refundPayment: { reference: string; status: string } | null }) {
    return {
      id: r.id,
      originalPaymentId: r.originalPaymentId,
      contributionId: r.contributionId,
      disputeId: r.disputeId,
      amount: Money.ofSantim(r.amount).toJSON(),
      reasonCode: r.reasonCode,
      status: r.status,
      requestedById: r.requestedById,
      reviewedById: r.reviewedById,
      decisionNote: r.decisionNote,
      refundPayment: r.refundPayment,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }
}
