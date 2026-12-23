import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  ActorType,
  PaymentDirection,
  PaymentEventSource,
  PaymentProvider,
  PaymentPurpose,
  PaymentStatus,
  PaymentTransaction,
  Prisma,
} from '@prisma/client';
import type Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { AppError, InvariantViolation } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { lockGroupRow } from '../../ekub/application/group-access';
import { LedgerService } from '../../ledger/application/ledger.service';
import { suspenseReceipt } from '../../ledger/domain/templates';
import { ACTIVE_PAYMENT, canMove, claimContradicts, decide, PaymentEffect } from '../domain/payment-state';
import {
  NextAction,
  ProviderRejectedError,
  ProviderStatus,
  ProviderStatusResult,
  ProviderUnavailableError,
  ProviderUnknownOutcomeError,
} from '../infrastructure/providers/provider.port';
import { ProviderRegistry } from '../infrastructure/providers/provider.registry';
import type { PaymentProviderAdapter as ActiveProviderAdapter } from '../infrastructure/providers/provider.port';
import { OutcomeContext, PaymentOutcomeHandler, SettlementRouter } from './settlement-router';

const REFERENCE_PREFIX: Record<PaymentDirection, string> = { COLLECTION: 'DEP', DISBURSEMENT: 'PAY' };
const REFUND_PREFIX = 'RFD';
const BATCH = 100;

export interface NewPayment {
  direction: PaymentDirection;
  purpose: PaymentPurpose;
  provider: PaymentProvider;
  amount: Money;
  customerFee?: Money;
  payerUserId?: string | null;
  payeeUserId?: string | null;
  obligationId?: string | null;
  invoiceId?: string | null;
  idempotencyScope: string;
  idempotencyKey: string;
}

export interface PaymentView {
  id: string;
  reference: string;
  purpose: PaymentPurpose;
  status: PaymentStatus;
  amount: ReturnType<Money['toJSON']>;
  customerFee: ReturnType<Money['toJSON']>;
  total: ReturnType<Money['toJSON']>;
  provider: string;
  createdAt: Date;
  verifiedAt: Date | null;
  expiresAt: Date | null;
  failure: { code: string; message: string | null } | null;
}

export interface InitiationResult {
  payment: PaymentTransaction;
  nextAction: NextAction | null;
}

/** Poll interval by payment age (docs/07 §2.1: 1, 2, 5, 10, 30 min, then hourly to 24 h). */
function pollIntervalSeconds(ageMs: number): number {
  const min = ageMs / 60_000;
  if (min < 3) return 60;
  if (min < 10) return 120;
  if (min < 30) return 300;
  if (min < 60) return 600;
  if (min < 120) return 1_800;
  return 3_600;
}

/**
 * Payment transactions and their state machine (docs/09 §3). Success is only ever set from a
 * server-initiated, authenticated status query whose amount, currency and reference match.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly registry: ProviderRegistry,
    private readonly router: SettlementRouter,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly audit: AuditService,
  ) {}

  // ---------------------------------------------------------------- creation and initiation

  /** Inserts a CREATED payment inside the caller's transaction (amounts are server-computed). */
  async create(tx: Tx, input: NewPayment): Promise<PaymentTransaction> {
    const fee = input.customerFee ?? Money.zero();
    const payment = await tx.paymentTransaction.create({
      data: {
        reference: `${input.purpose === 'REFUND' ? REFUND_PREFIX : REFERENCE_PREFIX[input.direction]}-${randomBytes(10).toString('hex').toUpperCase()}`,
        providerId: input.provider.id,
        direction: input.direction,
        purpose: input.purpose,
        status: 'CREATED',
        amount: input.amount.santim,
        customerFeeAmount: fee.santim,
        totalAmount: input.amount.add(fee).santim,
        payerUserId: input.payerUserId ?? null,
        payeeUserId: input.payeeUserId ?? null,
        obligationId: input.obligationId ?? null,
        invoiceId: input.invoiceId ?? null,
        idempotencyScope: input.idempotencyScope,
        idempotencyKey: input.idempotencyKey,
        expiresAt: addHours(this.clock.now(), this.config.get('PAYMENT_EXPIRY_HOURS')),
      },
    });
    await tx.paymentTransactionEvent.create({
      data: { paymentTransactionId: payment.id, fromStatus: null, toStatus: 'CREATED', source: 'API' },
    });
    return payment;
  }

  /**
   * Asks the provider to collect (outside any DB transaction). Initiation is never blind-retried:
   * an unknown outcome is resolved by querying with our reference, never by sending again.
   */
  async initiateCollection(
    paymentId: string,
    opts: { payerMsisdn?: string; returnUrl?: string; description: string },
  ): Promise<InitiationResult> {
    const payment = await this.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: paymentId },
      include: { provider: true },
    });
    let provider;
    try {
      provider = await this.registry.get(payment.provider.code);
    } catch (err) {
      await this.applyLocalFailure(payment.id, 'PROVIDER_UNAVAILABLE', 'Provider unavailable before sending');
      throw err;
    }
    try {
      const res = await this.registry.call(provider.row.code, () =>
        provider.adapter.initiateCollection({
          reference: payment.reference,
          amountSantim: payment.totalAmount,
          currency: 'ETB',
          payerMsisdn: opts.payerMsisdn,
          description: opts.description,
          returnUrl: opts.returnUrl,
          expiresAt: payment.expiresAt ?? addHours(this.clock.now(), 1),
        }),
      );
      const updated = await this.markInitiated(payment.id, res.providerReference ?? null, null);
      return { payment: updated, nextAction: res.nextAction };
    } catch (err) {
      if (err instanceof ProviderRejectedError) {
        const failed = await this.applyLocalFailure(payment.id, err.code, err.message);
        return { payment: failed, nextAction: null };
      }
      if (err instanceof ProviderUnavailableError) {
        await this.applyLocalFailure(payment.id, 'PROVIDER_UNAVAILABLE', err.message);
        throw new AppError('PROVIDER_UNAVAILABLE', 'This payment method is not available right now');
      }
      if (err instanceof ProviderUnknownOutcomeError) {
        // The request may have reached the provider: wait for evidence; the poller asks with our reference.
        const updated = await this.markInitiated(payment.id, null, 'INITIATION_UNCONFIRMED');
        return {
          payment: updated,
          nextAction: { type: 'USSD_PUSH', instructions: 'Check your phone for a payment prompt.' },
        };
      }
      throw err;
    }
  }

  /**
   * Sends money out (payout or refund), outside any DB transaction. The reservation journal was
   * posted when the payment was created. Outcomes:
   *  - SUBMITTED: accepted; confirmation comes from status evidence.
   *  - UNCONFIRMED: the request may have reached the provider; never resent, only queried.
   *  - REJECTED: definitively refused; the purpose handler releases the reservation.
   *  - NOT_SENT: provider unavailable before sending; the payment stays CREATED and the caller
   *    may resend later with the same reference (the provider's idempotency key).
   */
  async initiateOutbound(
    paymentId: string,
    send: (
      adapter: ActiveProviderAdapter,
      payment: PaymentTransaction,
    ) => Promise<{ providerReference?: string }>,
  ): Promise<{
    outcome: 'SUBMITTED' | 'UNCONFIRMED' | 'REJECTED' | 'NOT_SENT';
    payment: PaymentTransaction;
  }> {
    const payment = await this.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: paymentId },
      include: { provider: true },
    });
    if (payment.status !== 'CREATED') return { outcome: 'SUBMITTED', payment };
    let provider;
    try {
      provider = await this.registry.get(payment.provider.code);
    } catch {
      return { outcome: 'NOT_SENT', payment };
    }
    try {
      const res = await this.registry.call(provider.row.code, () => send(provider.adapter, payment));
      return {
        outcome: 'SUBMITTED',
        payment: await this.markInitiated(payment.id, res.providerReference ?? null, null),
      };
    } catch (err) {
      if (err instanceof ProviderRejectedError) {
        return {
          outcome: 'REJECTED',
          payment: await this.applyLocalFailure(payment.id, err.code, err.message),
        };
      }
      if (err instanceof ProviderUnavailableError) return { outcome: 'NOT_SENT', payment };
      if (err instanceof ProviderUnknownOutcomeError) {
        return {
          outcome: 'UNCONFIRMED',
          payment: await this.markInitiated(payment.id, null, 'INITIATION_UNCONFIRMED'),
        };
      }
      // Anything unexpected after the call started is treated as an unknown outcome: never resend.
      this.logger.error({ paymentId, err: (err as Error).message }, 'outbound initiation error');
      return {
        outcome: 'UNCONFIRMED',
        payment: await this.markInitiated(payment.id, null, 'INITIATION_ERROR'),
      };
    }
  }

  // ---------------------------------------------------------------- evidence

  /** Server-initiated status query, then the decision table. */
  async verify(
    paymentId: string,
    source: PaymentEventSource,
    opts: { webhookId?: string; claimed?: ProviderStatus } = {},
  ): Promise<PaymentTransaction> {
    const payment = await this.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: paymentId },
      include: { provider: true },
    });
    return this.applyEvidence(paymentId, await this.queryProvider(payment), source, opts);
  }

  /** A server-initiated provider status query for one of our payments (no state change). */
  async queryProvider(
    payment: PaymentTransaction & { provider: PaymentProvider },
  ): Promise<ProviderStatusResult> {
    const provider = await this.registry.forEvents(payment.provider.code);
    if (!provider) throw new AppError('PROVIDER_UNAVAILABLE');
    const refs = { reference: payment.reference, providerReference: payment.providerReference };
    return payment.direction === 'COLLECTION'
      ? provider.adapter.queryCollection(refs)
      : payment.purpose === 'REFUND' && provider.adapter.queryRefund
        ? provider.adapter.queryRefund(refs)
        : provider.adapter.queryDisbursement(refs);
  }

  /** Applies verified provider evidence in one transaction: transition + events + ledger + domain. */
  async applyEvidence(
    paymentId: string,
    result: ProviderStatusResult,
    source: PaymentEventSource,
    opts: { webhookId?: string; claimed?: ProviderStatus; actorId?: string } = {},
  ): Promise<PaymentTransaction> {
    return this.prisma.inTransaction(async (tx) => {
      const payment = await this.lockPayment(tx, paymentId);
      const provider = await tx.paymentProvider.findUniqueOrThrow({ where: { id: payment.providerId } });

      if (opts.claimed && claimContradicts(payment.status, opts.claimed)) {
        await this.risk(tx, payment, 'PAYMENT_EVIDENCE_CONTRADICTION', 'HIGH', {
          held: payment.status,
          claimed: opts.claimed,
          verified: result.status,
        });
      }

      const matches =
        result.status === 'SUCCEEDED' &&
        result.amountSantim === payment.totalAmount &&
        (result.currency ?? 'ETB') === 'ETB' &&
        (!payment.providerReference ||
          !result.providerReference ||
          payment.providerReference === result.providerReference);
      const decision = decide(payment.status, { status: result.status, matches });

      const evidence = {
        providerReference: payment.providerReference ?? result.providerReference ?? null,
        providerStatusRaw: result.rawStatus.slice(0, 100),
      };
      if (!decision.to) {
        await tx.paymentTransaction.update({ where: { id: payment.id }, data: evidence });
        return { ...payment, ...evidence };
      }

      const moved = await this.move(tx, payment, decision.to, source, {
        data: {
          ...evidence,
          ...(decision.to === 'SUCCEEDED' ? { verifiedAt: this.clock.now() } : {}),
          ...(decision.to === 'FAILED' || decision.to === 'EXPIRED'
            ? {
                failureCode:
                  decision.to === 'EXPIRED' ? 'EXPIRED' : `PROVIDER_${result.rawStatus}`.slice(0, 64),
              }
            : {}),
        },
        detail: {
          verified: result.status,
          rawStatus: result.rawStatus,
          amount: result.amountSantim?.toString() ?? null,
        },
        webhookId: opts.webhookId,
        actorId: opts.actorId,
      });
      await this.applyEffect(
        { tx, payment: moved, provider, result, source, actorId: opts.actorId },
        decision.effect,
      );
      return moved;
    });
  }

  /** The domain handler for a payment purpose (staff resolutions run it after a manual transition). */
  handlerFor(purpose: PaymentPurpose): PaymentOutcomeHandler {
    return this.router.get(purpose);
  }

  /** Customer "refresh": a provider status query, never a client claim. */
  async refreshStatus(principal: Principal, paymentId: string): Promise<PaymentView> {
    const payment = await this.ownPayment(principal, paymentId);
    if (ACTIVE_PAYMENT.includes(payment.status) || payment.status === 'SUCCEEDED') {
      await this.verify(payment.id, 'API');
    }
    return this.view(
      await this.prisma.paymentTransaction.findUniqueOrThrow({
        where: { id: payment.id },
        include: { provider: true },
      }),
    );
  }

  async get(principal: Principal, paymentId: string): Promise<PaymentView> {
    const p = await this.ownPayment(principal, paymentId);
    return this.view(p);
  }

  // ---------------------------------------------------------------- jobs

  /** payments.poll-pending: query active collections on the backoff schedule. */
  async pollPending(): Promise<number> {
    const now = this.clock.now();
    const pending = await this.prisma.paymentTransaction.findMany({
      where: { status: { in: ACTIVE_PAYMENT }, direction: 'COLLECTION', expiresAt: { gt: now } },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: { id: true, createdAt: true },
    });
    let polled = 0;
    for (const p of pending) {
      const interval = pollIntervalSeconds(now.getTime() - p.createdAt.getTime());
      const due = await this.redis.set(`pay-poll:${p.id}`, '1', 'EX', interval, 'NX');
      if (due !== 'OK') continue;
      try {
        await this.verify(p.id, 'STATUS_POLL');
        polled++;
      } catch (err) {
        this.logger.warn({ paymentId: p.id, err: (err as Error).message }, 'status poll failed');
      }
    }
    return polled;
  }

  /** payments.expire-stale: one last authoritative query, then EXPIRED (still reconciled later). */
  async expireStale(): Promise<number> {
    const stale = await this.prisma.paymentTransaction.findMany({
      where: {
        status: { in: ACTIVE_PAYMENT },
        direction: 'COLLECTION',
        expiresAt: { lte: this.clock.now() },
      },
      take: BATCH,
      select: { id: true },
    });
    for (const s of stale) {
      try {
        const p = await this.verify(s.id, 'STATUS_POLL');
        if (ACTIVE_PAYMENT.includes(p.status)) {
          await this.applyEvidence(s.id, { status: 'EXPIRED', rawStatus: 'TTL_ELAPSED' }, 'STATUS_POLL');
        }
      } catch (err) {
        this.logger.warn({ paymentId: s.id, err: (err as Error).message }, 'expiry check failed');
      }
    }
    return stale.length;
  }

  // ---------------------------------------------------------------- shared helpers

  /** Locks the payment row after its group (lock order: group → domain rows → ledger → audit). */
  async lockPayment(tx: Tx, paymentId: string): Promise<PaymentTransaction> {
    const groupId = await this.groupOf(tx, paymentId);
    if (groupId) await lockGroupRow(tx, groupId);
    await tx.$queryRaw`SELECT id FROM payment_transactions WHERE id = ${paymentId}::uuid FOR UPDATE`;
    return tx.paymentTransaction.findUniqueOrThrow({ where: { id: paymentId } });
  }

  /** Guarded transition with its event row (append-only history of every status change). */
  async move(
    tx: Tx,
    payment: PaymentTransaction,
    to: PaymentStatus,
    source: PaymentEventSource,
    opts: {
      data?: Prisma.PaymentTransactionUpdateManyMutationInput;
      detail?: Record<string, unknown>;
      webhookId?: string;
      actorId?: string | null;
    } = {},
  ): Promise<PaymentTransaction> {
    if (!canMove(payment.status, to))
      throw new InvariantViolation(`illegal payment transition ${payment.status} → ${to}`);
    const updated = await tx.paymentTransaction.updateMany({
      where: { id: payment.id, status: payment.status, version: payment.version },
      data: { ...opts.data, status: to, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new AppError('CONFLICT', 'Payment changed concurrently');
    await tx.paymentTransactionEvent.create({
      data: {
        paymentTransactionId: payment.id,
        fromStatus: payment.status,
        toStatus: to,
        source,
        webhookId: opts.webhookId ?? null,
        actorId: opts.actorId ?? null,
        detail: (opts.detail ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    // Money moved, moved back, or a payment held for a person to check: also in the audit log.
    if (AUDITED_PAYMENT_STATUSES.has(to)) {
      await this.audit.record(tx, {
        actorType: auditActor(source, opts.actorId),
        actorId: opts.actorId ?? null,
        action: `payment.${to.toLowerCase()}`,
        resourceType: 'payment',
        resourceId: payment.id,
        outcome: 'SUCCESS',
        changes: {
          from: payment.status,
          to,
          source,
          purpose: payment.purpose,
          amount: Money.ofSantim(payment.totalAmount).toDecimalString(),
        },
      });
    }
    await this.outbox.add(tx, {
      aggregateType: 'payment',
      aggregateId: payment.id,
      eventType: `payment.${to.toLowerCase()}`,
      payload: {
        paymentId: payment.id,
        purpose: payment.purpose,
        payerUserId: payment.payerUserId,
        from: payment.status,
      },
    });
    return tx.paymentTransaction.findUniqueOrThrow({ where: { id: payment.id } });
  }

  view(p: PaymentTransaction & { provider: PaymentProvider }): PaymentView {
    return {
      id: p.id,
      reference: p.reference,
      purpose: p.purpose,
      status: p.status,
      amount: Money.ofSantim(p.amount).toJSON(),
      customerFee: Money.ofSantim(p.customerFeeAmount).toJSON(),
      total: Money.ofSantim(p.totalAmount).toJSON(),
      provider: p.provider.code,
      createdAt: p.createdAt,
      verifiedAt: p.verifiedAt,
      expiresAt: p.expiresAt,
      failure: p.failureCode ? { code: p.failureCode, message: p.failureMessage } : null,
    };
  }

  async risk(
    tx: Tx,
    payment: PaymentTransaction,
    type: string,
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    details: Record<string, unknown>,
  ): Promise<void> {
    await tx.riskEvent.create({
      data: {
        type,
        severity,
        subjectUserId: payment.payerUserId ?? payment.payeeUserId,
        groupId: await this.groupOf(tx, payment.id),
        details: { paymentId: payment.id, reference: payment.reference, ...details } as Prisma.InputJsonValue,
      },
    });
  }

  // ---------------------------------------------------------------- internals

  private async applyEffect(ctx: OutcomeContext, effect: PaymentEffect): Promise<void> {
    const handler = this.router.get(ctx.payment.purpose);
    switch (effect) {
      case 'NONE':
        return;
      case 'SUCCEEDED':
        return handler.succeeded(ctx);
      case 'FAILED':
        return handler.failed(ctx, 'FAILED');
      case 'EXPIRED':
        return handler.failed(ctx, 'EXPIRED');
      case 'REVERSED':
        return handler.reversed(ctx);
      case 'SUSPENSE_AMOUNT_MISMATCH':
      case 'SUSPENSE_LATE_SUCCESS': {
        if (ctx.payment.direction === 'COLLECTION') await this.postSuspense(ctx, effect);
        return handler.needsReview(ctx, effect);
      }
      case 'CONTRADICTION':
        await this.risk(ctx.tx, ctx.payment, 'PAYMENT_EVIDENCE_CONTRADICTION', 'HIGH', {
          verified: ctx.result?.status ?? null,
        });
        return handler.needsReview(ctx, effect);
    }
  }

  /** Real money the platform received but cannot apply: CUSTODY suspense (docs/08 template 7). */
  private async postSuspense(
    ctx: OutcomeContext,
    reason: 'SUSPENSE_AMOUNT_MISMATCH' | 'SUSPENSE_LATE_SUCCESS',
  ): Promise<void> {
    const received = Money.ofSantim(ctx.result?.amountSantim ?? ctx.payment.totalAmount);
    if (received.isPositive()) {
      await this.ledger.ensureProviderAccounts(ctx.tx, ctx.provider.code, ctx.provider.id);
      await this.ledger.post(
        ctx.tx,
        suspenseReceipt({
          key: ctx.payment.id,
          sourceId: ctx.payment.id,
          provider: ctx.provider.code,
          amount: received,
          groupId: await this.groupOf(ctx.tx, ctx.payment.id),
          reason,
        }),
        { type: 'SYSTEM' },
      );
    }
    await this.risk(
      ctx.tx,
      ctx.payment,
      reason === 'SUSPENSE_AMOUNT_MISMATCH' ? 'PAYMENT_AMOUNT_MISMATCH' : 'PAYMENT_LATE_SUCCESS',
      'HIGH',
      {
        expected: ctx.payment.totalAmount.toString(),
        reported: ctx.result?.amountSantim?.toString() ?? null,
      },
    );
  }

  private async markInitiated(
    paymentId: string,
    providerReference: string | null,
    raw: string | null,
  ): Promise<PaymentTransaction> {
    return this.prisma.inTransaction(async (tx) => {
      const payment = await this.lockPayment(tx, paymentId);
      if (payment.status !== 'CREATED') return payment; // evidence already arrived
      return this.move(tx, payment, 'PENDING_PROVIDER', 'API', {
        data: { providerReference, providerStatusRaw: raw, initiatedAt: this.clock.now() },
      });
    });
  }

  /** Failure we know of without provider evidence: nothing was sent, or the provider refused outright. */
  private async applyLocalFailure(
    paymentId: string,
    code: string,
    message: string,
  ): Promise<PaymentTransaction> {
    return this.prisma.inTransaction(async (tx) => {
      const payment = await this.lockPayment(tx, paymentId);
      if (payment.status !== 'CREATED') return payment;
      const provider = await tx.paymentProvider.findUniqueOrThrow({ where: { id: payment.providerId } });
      const moved = await this.move(tx, payment, 'FAILED', 'API', {
        data: { failureCode: code.slice(0, 64), failureMessage: message.slice(0, 500) },
      });
      await this.router
        .get(moved.purpose)
        .failed({ tx, payment: moved, provider, result: null, source: 'API' }, 'REJECTED');
      return moved;
    });
  }

  private async ownPayment(principal: Principal, paymentId: string) {
    const p = await this.prisma.paymentTransaction.findUnique({
      where: { id: paymentId },
      include: { provider: true },
    });
    if (!p || p.payerUserId !== principal.userId) throw new AppError('NOT_FOUND');
    return p;
  }

  /** The group whose money a payment concerns (contribution, payout or a pool refund), if any. */
  async groupOf(db: Tx | PrismaService, paymentId: string): Promise<string | null> {
    const rows = await db.$queryRaw<Array<{ group_id: string | null }>>`
      SELECT COALESCE(o.group_id, r.group_id, oo.group_id) AS group_id
        FROM payment_transactions p
        LEFT JOIN contribution_obligations o ON o.id = p.obligation_id
        LEFT JOIN payouts po ON po.payment_transaction_id = p.id
        LEFT JOIN payout_requests r ON r.id = po.payout_request_id
        LEFT JOIN refund_requests rr ON rr.refund_payment_transaction_id = p.id AND rr.reason_code <> 'SUSPENSE_REFUND'
        LEFT JOIN payment_transactions op ON op.id = rr.original_payment_id
        LEFT JOIN contribution_obligations oo ON oo.id = op.obligation_id
       WHERE p.id = ${paymentId}::uuid`;
    return rows[0]?.group_id ?? null;
  }
}

const AUDITED_PAYMENT_STATUSES: ReadonlySet<PaymentStatus> = new Set<PaymentStatus>([
  'SUCCEEDED',
  'REVERSED',
  'NEEDS_REVIEW',
]);

function auditActor(source: PaymentEventSource, actorId: string | null | undefined): ActorType {
  if (source === 'STAFF') return 'STAFF';
  if (source === 'WEBHOOK') return 'PROVIDER';
  if (source === 'API' && actorId) return 'CUSTOMER';
  return 'SYSTEM';
}
