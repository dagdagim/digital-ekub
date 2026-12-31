import { CreditUse, ReferralsService } from '../../ekub/application/referrals.service';
import { Injectable, OnModuleInit } from '@nestjs/common';
import type {
  BillingInterval,
  Invoice,
  PlanTier,
  Prisma,
  Subscription,
  SubscriptionPlan,
} from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { LedgerService } from '../../ledger/application/ledger.service';
import { companyRevenueReceipt, subscriptionPayment, suspenseReceipt } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import {
  OutcomeContext,
  PaymentOutcomeHandler,
  SettlementRouter,
} from '../../payments/application/settlement-router';
import { ACTIVE_PAYMENT } from '../../payments/domain/payment-state';
import type { NextAction } from '../../payments/infrastructure/providers/provider.port';
import { ProviderRegistry } from '../../payments/infrastructure/providers/provider.registry';
import { EntitlementsService } from '../../users/application/entitlements.service';
import { PayoutAccountsService } from '../../users/application/payout-accounts.service';
import { rateLabel } from '../../../common/domain/platform-fees';
import { toRate } from '../../ekub/application/platform-fees.reader';
import { MONTHS, minBig, perYear, unusedValue } from './plan-upgrade';

const LIVE = ['TRIALING', 'ACTIVE', 'PAST_DUE'] as const;

export function addMonths(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  out.setUTCMonth(out.getUTCMonth() + months);
  return out;
}

/**
 * Organizer subscriptions and invoices (docs/05 §13, docs/17 D-22): a paid plan activates only after
 * a verified collection of its invoice. Renewals are re-subscriptions (no stored wallet credentials).
 */
@Injectable()
export class SubscriptionsService implements PaymentOutcomeHandler, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly registry: ProviderRegistry,
    private readonly payments: PaymentsService,
    private readonly router: SettlementRouter,
    private readonly ledger: LedgerService,
    private readonly entitlements: EntitlementsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly referrals: ReferralsService,
    private readonly payoutAccounts: PayoutAccountsService,
  ) {}

  onModuleInit(): void {
    this.router.register('SUBSCRIPTION', this);
  }

  // ---------------------------------------------------------------- customer

  async plans() {
    const rows = await this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: [{ price: 'asc' }, { code: 'asc' }],
    });
    const rates = await this.commissions(rows.map((p) => p.code));
    return rows.map((p) => ({ ...this.planView(p), companyCommission: rates(p.code) }));
  }

  async me(userId: string) {
    // The running plan first: an upgrade being paid for does not hide it.
    const sub =
      (await this.prisma.subscription.findFirst({
        where: { userId, status: { in: [...LIVE] } },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      })) ??
      (await this.prisma.subscription.findFirst({
        where: { userId, status: 'PENDING' },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      }));
    const ent = await this.entitlements.of(userId);
    const live = sub && (LIVE as readonly string[]).includes(sub.status) ? sub.plan.code : null;
    return {
      companyCommission: (await this.commissions(live ? [live] : []))(live),
      subscription: sub ? this.subscriptionView(sub) : null,
      entitlements: {
        ...ent,
        maxPotPerRound: ent.maxPotPerRound === null ? null : Money.ofSantim(ent.maxPotPerRound).toJSON(),
      },
    };
  }

  async subscribe(
    principal: Principal,
    input: {
      planId: string;
      providerCode: string;
      payerAccount?: string;
      payoutAccountId?: string;
      returnUrl?: string;
    },
    idempotencyKey: string,
    client: ClientInfo,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId } });
    let payer = input.payerAccount;
    if (input.payoutAccountId) {
      const saved = await this.payoutAccounts.ownNumber(user.id, input.payoutAccountId);
      if (saved.providerCode !== input.providerCode) {
        throw new AppError('VALIDATION_FAILED', 'The saved account is with another wallet', {}, [
          {
            field: 'payoutAccountId',
            code: 'PROVIDER_MISMATCH',
            message: 'Saved account: it is with another wallet',
          },
        ]);
      }
      payer = saved.number;
    }
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { id: input.planId } });
    if (!plan || !plan.isActive) throw new AppError('NOT_FOUND');
    if (plan.price <= 0n) throw new AppError('VALIDATION_FAILED', 'The free tier needs no subscription');
    if (!kycAtLeast(user.kycLevel, 'L2_VERIFIED'))
      throw new AppError('KYC_LEVEL_INSUFFICIENT', undefined, { required: 'L2_VERIFIED' });

    const prepared = await this.prisma.inTransaction(async (tx) => {
      const { invoice } = await this.openInvoice(tx, user.id, plan);
      const provider = await this.registry.get(input.providerCode, tx);
      const payment = await this.payments.create(tx, {
        direction: 'COLLECTION',
        purpose: 'SUBSCRIPTION',
        provider: provider.row,
        amount: Money.ofSantim(invoice.total),
        payerUserId: user.id,
        invoiceId: invoice.id,
        idempotencyScope: `subscription:${user.id}`,
        idempotencyKey,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'subscription.started',
        resourceType: 'subscription',
        resourceId: invoice.subscriptionId,
        outcome: 'SUCCESS',
        changes: { planId: plan.id, invoiceId: invoice.id, paymentId: payment.id },
        ...clientAudit(client),
      });
      return { subscriptionId: invoice.subscriptionId, invoiceId: invoice.id, paymentId: payment.id };
    });

    const res = await this.payments.initiateCollection(prepared.paymentId, {
      payerMsisdn: payer,
      returnUrl: input.returnUrl,
      description: `Ekub ${plan.name} subscription`.slice(0, 100),
    });
    const sub = await this.prisma.subscription.findUniqueOrThrow({
      where: { id: prepared.subscriptionId },
      include: { plan: true },
    });
    const invoice = await this.prisma.invoice.findUniqueOrThrow({ where: { id: prepared.invoiceId } });
    return {
      subscription: this.subscriptionView(sub),
      invoice: this.invoiceView(invoice),
      payment: {
        paymentId: res.payment.id,
        status: res.payment.status,
        nextAction: res.nextAction as NextAction | null,
        expiresAt: res.payment.expiresAt,
      },
    };
  }

  async cancel(principal: Principal, input: { atPeriodEnd: boolean }, client: ClientInfo) {
    const id = await this.prisma.inTransaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { userId: principal.userId, status: { in: [...LIVE] } },
      });
      if (!sub) throw new AppError('NOT_FOUND');
      const now = this.clock.now();
      await tx.subscription.update({
        where: { id: sub.id },
        data: input.atPeriodEnd ? { cancelAtPeriodEnd: true } : { status: 'CANCELLED', cancelledAt: now },
      });
      await this.outbox.add(tx, {
        aggregateType: 'subscription',
        aggregateId: sub.id,
        eventType: 'subscription.cancelled',
        payload: { subscriptionId: sub.id, userId: principal.userId, atPeriodEnd: input.atPeriodEnd },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'subscription.cancelled',
        resourceType: 'subscription',
        resourceId: sub.id,
        outcome: 'SUCCESS',
        changes: { atPeriodEnd: input.atPeriodEnd },
        ...clientAudit(client),
      });
      return sub.id;
    });
    return this.subscriptionView(
      await this.prisma.subscription.findUniqueOrThrow({ where: { id }, include: { plan: true } }),
    );
  }

  async invoices(userId: string) {
    const rows = await this.prisma.invoice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((i) => this.invoiceView(i));
  }

  async invoice(userId: string, id: string) {
    const i = await this.prisma.invoice.findUnique({ where: { id } });
    if (!i || i.userId !== userId) throw new AppError('NOT_FOUND');
    return this.invoiceView(i);
  }

  /** Hourly: ended periods expire (or cancel); abandoned checkouts are voided. */
  async expireEnded(): Promise<number> {
    const now = this.clock.now();
    const users = await this.prisma.subscription.findMany({
      where: {
        OR: [
          { status: { in: [...LIVE] }, currentPeriodEnd: { lte: now } },
          {
            status: 'PENDING',
            createdAt: { lte: addHours(now, -(this.config.get('PAYMENT_EXPIRY_HOURS') + 1)) },
          },
        ],
      },
      select: { userId: true },
      distinct: ['userId'],
      take: 500,
    });
    for (const u of users) {
      await this.prisma.inTransaction(async (tx) => {
        await this.expireEndedFor(tx, u.userId, now);
        const stale = await tx.subscription.findMany({
          where: {
            userId: u.userId,
            status: 'PENDING',
            createdAt: { lte: addHours(now, -(this.config.get('PAYMENT_EXPIRY_HOURS') + 1)) },
          },
        });
        for (const s of stale) {
          if (!(await this.inFlight(tx, s.id))) await this.abandon(tx, s.id, now);
        }
      });
    }
    return users.length;
  }

  // ---------------------------------------------------------------- staff

  async adminList(q: { limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.subscription.findMany({
      where: cursor ? { id: { lt: cursor.id } } : {},
      include: { plan: true },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (s) => ({ ...this.subscriptionView(s), userId: s.userId }),
      (s) => ({ id: s.id }),
    );
  }

  async adminPlans() {
    const rows = await this.prisma.subscriptionPlan.findMany({
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    return rows.map((p) => this.planView(p));
  }

  /** A changed plan is a new version; older versions stop being offered but keep their subscribers. */
  async createPlan(
    staff: Principal,
    input: {
      code: string;
      name: string;
      tier: PlanTier;
      billingInterval: BillingInterval;
      price: string;
      limits: object;
    },
    client: ClientInfo,
  ) {
    // Typed as birr: 299 and 299.5 are 299.00 and 299.50.
    const [whole, cents = ''] = input.price.trim().split('.');
    const price = Money.parse(`${whole}.${cents.padEnd(2, '0')}`, 'ETB', 'price');
    // Only the limits that were filled in; the rest fall back to the free plan's numbers.
    const limits: Record<string, unknown> = Object.fromEntries(
      Object.entries({ ...input.limits }).filter(([, v]) => v !== undefined && v !== null),
    );
    if (typeof limits.maxPotPerRound === 'string') {
      const [w, c = ''] = limits.maxPotPerRound.trim().split('.');
      limits.maxPotPerRound = Money.parse(
        `${w}.${c.padEnd(2, '0')}`,
        'ETB',
        'limits.maxPotPerRound',
      ).toDecimalString();
    }
    const plan = await this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${input.code}`}))`;
      const last = await tx.subscriptionPlan.findFirst({
        where: { code: input.code },
        orderBy: { version: 'desc' },
      });
      await tx.subscriptionPlan.updateMany({
        where: { code: input.code, isActive: true },
        data: { isActive: false },
      });
      const created = await tx.subscriptionPlan.create({
        data: {
          code: input.code,
          version: (last?.version ?? 0) + 1,
          name: input.name,
          tier: input.tier,
          billingInterval: input.billingInterval,
          price: price.santim,
          limits: limits as Prisma.InputJsonValue,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'subscription_plan.created',
        resourceType: 'subscription_plan',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: { code: created.code, version: created.version, price: price.toDecimalString() },
        ...clientAudit(client),
      });
      return created;
    });
    return this.planView(plan);
  }

  // ---------------------------------------------------------------- provider evidence (SUBSCRIPTION)

  async succeeded(ctx: OutcomeContext): Promise<void> {
    const { tx, payment, provider } = ctx;
    const { invoice, sub } = await this.lockFor(ctx);
    if (invoice.status === 'PAID') return;
    const otherLive = await this.otherLive(tx, sub);
    if (invoice.status !== 'OPEN' || sub.status !== 'PENDING' || otherLive > 0) {
      // Real money for a checkout that is gone: held in suspense for review/refund.
      await this.ledger.post(
        tx,
        suspenseReceipt({
          key: payment.id,
          sourceId: payment.id,
          provider: provider.code,
          amount: Money.ofSantim(payment.totalAmount),
          reason: 'SUBSCRIPTION_UNAPPLIED',
        }),
        { type: 'SYSTEM' },
      );
      await this.payments.risk(tx, payment, 'PAYMENT_UNAPPLIED', 'HIGH', {
        invoiceId: invoice.id,
        subscriptionId: sub.id,
      });
      return;
    }
    const posted = await this.ledger.post(
      tx,
      subscriptionPayment({
        paymentId: payment.id,
        provider: provider.code,
        net: Money.ofSantim(invoice.subtotal),
        tax: Money.ofSantim(invoice.taxAmount),
      }),
      { type: 'SYSTEM' },
    );
    const now = this.clock.now();
    const plan = await tx.subscriptionPlan.findUniqueOrThrow({ where: { id: sub.planId } });
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: 'PAID', paidAt: now, ledgerTransactionId: posted.id },
    });
    await this.endReplaced(tx, sub, now);
    await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: addMonths(now, MONTHS[plan.billingInterval]),
      },
    });
    await this.event(ctx, sub, 'subscription.activated', { invoiceId: invoice.id });
  }

  async failed(ctx: OutcomeContext, reason: 'FAILED' | 'EXPIRED' | 'REJECTED'): Promise<void> {
    const { sub, invoice } = await this.lockFor(ctx);
    if (invoice.status !== 'OPEN' || sub.status !== 'PENDING') return;
    await this.abandon(ctx.tx, sub.id, this.clock.now());
    await this.event(ctx, sub, 'subscription.payment_failed', { reason });
  }

  async needsReview(ctx: OutcomeContext, reason: string): Promise<void> {
    const { sub } = await this.lockFor(ctx);
    await this.event(ctx, sub, 'subscription.payment_needs_review', { reason });
  }

  async reversed(ctx: OutcomeContext): Promise<void> {
    const { invoice, sub } = await this.lockFor(ctx);
    if (invoice.ledgerTransactionId) {
      await this.ledger.reverse(
        ctx.tx,
        invoice.ledgerTransactionId,
        'Subscription payment reversed by provider',
        { type: 'PROVIDER' },
      );
    }
    await ctx.tx.invoice.update({ where: { id: invoice.id }, data: { status: 'UNCOLLECTIBLE' } });
    if ((LIVE as readonly string[]).includes(sub.status)) {
      await ctx.tx.subscription.update({
        where: { id: sub.id },
        data: { status: 'CANCELLED', cancelledAt: this.clock.now() },
      });
    }
    await this.payments.risk(ctx.tx, ctx.payment, 'PAYMENT_CHARGEBACK', 'CRITICAL', {
      invoiceId: invoice.id,
    });
    await this.event(ctx, sub, 'subscription.payment_reversed', { invoiceId: invoice.id });
  }

  // ---------------------------------------------------------------- shared with transfers

  /**
   * Opens a PENDING subscription and its invoice (one live or pending subscription per user). A
   * pending one whose payment is still in flight blocks a new checkout; any other is abandoned.
   */
  async openInvoice(
    tx: Tx,
    userId: string,
    plan: SubscriptionPlan,
  ): Promise<{ sub: Subscription; invoice: Invoice }> {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    const now = this.clock.now();
    await this.expireEndedFor(tx, userId, now);
    const live = await tx.subscription.findFirst({
      where: { userId, status: { in: [...LIVE] } },
      include: { plan: true },
    });
    if (live && perYear(plan) <= perYear(live.plan)) {
      throw new AppError(
        'SUBSCRIPTION_ALREADY_ACTIVE',
        'Your plan is still running. You can move to a bigger plan now, or to a smaller one when this one ends.',
        { subscriptionId: live.id },
      );
    }
    for (const pending of await tx.subscription.findMany({ where: { userId, status: 'PENDING' } })) {
      const busy = await this.inFlight(tx, pending.id);
      if (busy) throw new AppError('PAYMENT_ALREADY_IN_PROGRESS', undefined, busy);
      await this.abandon(tx, pending.id, now);
    }
    // An upgrade: the days left on the running plan come off first (at least 1 birr stays to pay).
    const unused = live && plan.price > 100n ? minBig(unusedValue(live, now), plan.price - 100n) : 0n;
    // Referral credit comes off next; VAT is on what is left to pay.
    const credit = await this.referrals.spend(tx, userId, plan.price - unused);
    const subtotal = plan.price - unused - credit.discount;
    const tax = (subtotal * BigInt(this.config.get('SUBSCRIPTION_VAT_BPS'))) / 10_000n;
    const seq = await tx.$queryRaw<Array<{ n: bigint }>>`SELECT nextval('invoice_number_seq') AS n`;
    const n = seq[0]!.n;
    const sub = await tx.subscription.create({
      data: {
        userId,
        planId: plan.id,
        status: 'PENDING',
        currentPeriodStart: now,
        currentPeriodEnd: now,
        replacesId: live?.id ?? null,
      },
    });
    const invoice = await tx.invoice.create({
      data: {
        number: `INV-${now.getUTCFullYear()}-${n.toString().padStart(6, '0')}`,
        subscriptionId: sub.id,
        userId,
        periodStart: now,
        periodEnd: addMonths(now, MONTHS[plan.billingInterval]),
        subtotal,
        taxAmount: tax,
        total: subtotal + tax,
        status: 'OPEN',
        dueAt: addHours(now, this.config.get('PAYMENT_EXPIRY_HOURS')),
        lines: [
          {
            description: `${plan.name} · ${plan.billingInterval.toLowerCase()}`,
            quantity: 1,
            unitPrice: Money.ofSantim(plan.price).toDecimalString(),
            amount: Money.ofSantim(plan.price).toDecimalString(),
          },
          ...(unused > 0n && live
            ? [
                {
                  description: `Unused days of ${live.plan.name}`,
                  quantity: 1,
                  unitPrice: `-${Money.ofSantim(unused).toDecimalString()}`,
                  amount: `-${Money.ofSantim(unused).toDecimalString()}`,
                },
              ]
            : []),
          ...(credit.discount > 0n
            ? [
                {
                  description: 'Referral credit',
                  quantity: 1,
                  unitPrice: `-${Money.ofSantim(credit.discount).toDecimalString()}`,
                  amount: `-${Money.ofSantim(credit.discount).toDecimalString()}`,
                  referralCredits: credit.uses,
                },
              ]
            : []),
        ] as Prisma.InputJsonValue,
      },
    });
    return { sub, invoice };
  }

  /** For a transfer to a company account: an organizer opens the invoice they will pay by hand. */
  async startByTransfer(principal: Principal, planId: string, client: ClientInfo) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId } });
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan || !plan.isActive) throw new AppError('NOT_FOUND');
    if (plan.price <= 0n) throw new AppError('VALIDATION_FAILED', 'The free tier needs no subscription');
    if (!kycAtLeast(user.kycLevel, 'L2_VERIFIED'))
      throw new AppError('KYC_LEVEL_INSUFFICIENT', undefined, { required: 'L2_VERIFIED' });
    const { sub, invoice } = await this.prisma.inTransaction(async (tx) => {
      const opened = await this.openInvoice(tx, user.id, plan);
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'subscription.started',
        resourceType: 'subscription',
        resourceId: opened.sub.id,
        outcome: 'SUCCESS',
        changes: { planId: plan.id, invoiceId: opened.invoice.id, by: 'TRANSFER' },
        ...clientAudit(client),
      });
      return opened;
    });
    return { subscription: this.subscriptionView({ ...sub, plan }), invoice: this.invoiceView(invoice) };
  }

  /**
   * Staff accepted a transfer for this invoice: book it (VAT apart from revenue) and start the
   * plan. Refused if the checkout is gone or another plan went live meanwhile.
   */
  async paidByTransfer(tx: Tx, invoiceId: string, manualPaymentId: string, staffId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${invoice.subscriptionId}::uuid FOR UPDATE`;
    const sub = await tx.subscription.findUniqueOrThrow({ where: { id: invoice.subscriptionId } });
    const otherLive = await this.otherLive(tx, sub);
    if (invoice.status !== 'OPEN' || sub.status !== 'PENDING' || otherLive > 0) {
      throw new AppError(
        'INVOICE_NOT_PAYABLE',
        'This plan was cancelled or another plan is active: refund the transfer',
      );
    }
    const posted = await this.ledger.post(
      tx,
      companyRevenueReceipt({
        manualPaymentId,
        purpose: 'SUBSCRIPTION_INVOICE',
        amount: Money.ofSantim(invoice.subtotal),
        tax: Money.ofSantim(invoice.taxAmount),
      }),
      { type: 'STAFF', id: staffId },
    );
    const now = this.clock.now();
    const plan = await tx.subscriptionPlan.findUniqueOrThrow({ where: { id: sub.planId } });
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: 'PAID', paidAt: now, ledgerTransactionId: posted.id },
    });
    await this.endReplaced(tx, sub, now);
    await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: addMonths(now, MONTHS[plan.billingInterval]),
      },
    });
    await this.outbox.add(tx, {
      aggregateType: 'subscription',
      aggregateId: sub.id,
      eventType: 'subscription.activated',
      payload: { subscriptionId: sub.id, userId: sub.userId, invoiceId: invoice.id, manualPaymentId },
    });
  }

  // ---------------------------------------------------------------- internals

  /**
   * The commission on Ekubs paid through the Digital Ekub account, by plan code: the plan's own
   * active rate, else the general one (no plan code). Same rule as PlatformFeesReader.current.
   */
  private async commissions(codes: string[]) {
    const now = this.clock.now();
    const rows = await this.prisma.feeSchedule.findMany({
      where: {
        kind: 'PAYOUT_SERVICE_FEE',
        status: 'ACTIVE',
        effectiveFrom: { lte: now },
        AND: [
          { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
          { OR: [{ planCode: null }, ...(codes.length ? [{ planCode: { in: codes } }] : [])] },
        ],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
    });
    const first = (plan: string | null) => rows.find((r) => r.planCode === plan) ?? null;
    return (plan: string | null) => {
      const row = (plan ? first(plan) : null) ?? first(null);
      return row ? { label: rateLabel(toRate(row))!, basisPoints: row.basisPoints } : null;
    };
  }

  /** Live plans other than this one and the one it replaces: any means the money cannot apply. */
  private otherLive(tx: Tx, sub: Subscription): Promise<number> {
    return tx.subscription.count({
      where: {
        userId: sub.userId,
        status: { in: [...LIVE] },
        id: { notIn: [sub.id, ...(sub.replacesId ? [sub.replacesId] : [])] },
      },
    });
  }

  /** An upgrade is paid: the plan it replaces ends now (one live plan per person). */
  private async endReplaced(tx: Tx, sub: Subscription, now: Date): Promise<void> {
    if (!sub.replacesId) return;
    const ended = await tx.subscription.updateMany({
      where: { id: sub.replacesId, status: { in: [...LIVE] } },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    if (ended.count > 0) {
      await this.outbox.add(tx, {
        aggregateType: 'subscription',
        aggregateId: sub.replacesId,
        eventType: 'subscription.upgraded',
        payload: { subscriptionId: sub.replacesId, userId: sub.userId, replacedBy: sub.id },
      });
    }
  }

  /** A payment for this subscription that may still succeed (provider checkout or reported transfer). */
  private async inFlight(tx: Tx, subscriptionId: string): Promise<Record<string, string> | null> {
    const payment = await tx.paymentTransaction.findFirst({
      where: { invoice: { subscriptionId }, status: { in: [...ACTIVE_PAYMENT, 'NEEDS_REVIEW'] } },
      select: { id: true },
    });
    if (payment) return { paymentId: payment.id };
    const invoices = await tx.invoice.findMany({ where: { subscriptionId }, select: { id: true } });
    const manual = await tx.manualPayment.findFirst({
      where: {
        purpose: 'SUBSCRIPTION_INVOICE',
        targetId: { in: invoices.map((i) => i.id) },
        status: 'PENDING',
      },
      select: { id: true },
    });
    return manual ? { manualPaymentId: manual.id } : null;
  }

  private async lockFor(ctx: OutcomeContext): Promise<{ invoice: Invoice; sub: Subscription }> {
    if (!ctx.payment.invoiceId) throw new AppError('NOT_FOUND');
    await ctx.tx.$queryRaw`SELECT id FROM invoices WHERE id = ${ctx.payment.invoiceId}::uuid FOR UPDATE`;
    const invoice = await ctx.tx.invoice.findUniqueOrThrow({ where: { id: ctx.payment.invoiceId } });
    await ctx.tx
      .$queryRaw`SELECT id FROM subscriptions WHERE id = ${invoice.subscriptionId}::uuid FOR UPDATE`;
    const sub = await ctx.tx.subscription.findUniqueOrThrow({ where: { id: invoice.subscriptionId } });
    return { invoice, sub };
  }

  private async abandon(tx: Tx, subscriptionId: string, now: Date): Promise<void> {
    await tx.subscription.update({
      where: { id: subscriptionId },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    const open = await tx.invoice.findMany({ where: { subscriptionId, status: 'OPEN' } });
    await tx.invoice.updateMany({ where: { subscriptionId, status: 'OPEN' }, data: { status: 'VOID' } });
    // Referral credit on a dropped invoice can be used again.
    for (const inv of open) {
      const lines = (inv.lines ?? []) as Array<{ referralCredits?: CreditUse[] }>;
      await this.referrals.giveBack(
        tx,
        lines.flatMap((l) => l.referralCredits ?? []),
      );
    }
  }

  private async expireEndedFor(tx: Tx, userId: string, now: Date): Promise<void> {
    const ended = await tx.subscription.findMany({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { lte: now } },
    });
    for (const s of ended) {
      await tx.subscription.update({
        where: { id: s.id },
        data: s.cancelAtPeriodEnd
          ? { status: 'CANCELLED', cancelledAt: s.cancelledAt ?? now }
          : { status: 'EXPIRED' },
      });
      await this.outbox.add(tx, {
        aggregateType: 'subscription',
        aggregateId: s.id,
        eventType: 'subscription.expired',
        payload: { subscriptionId: s.id, userId, cancelled: s.cancelAtPeriodEnd },
      });
    }
  }

  private async event(
    ctx: OutcomeContext,
    sub: Subscription,
    eventType: string,
    extra: Record<string, unknown>,
  ) {
    await this.outbox.add(ctx.tx, {
      aggregateType: 'subscription',
      aggregateId: sub.id,
      eventType,
      payload: { subscriptionId: sub.id, userId: sub.userId, paymentId: ctx.payment.id, ...extra },
    });
    await this.audit.record(ctx.tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: eventType,
      resourceType: 'subscription',
      resourceId: sub.id,
      outcome: 'SUCCESS',
      changes: { paymentId: ctx.payment.id, source: ctx.source, ...extra },
    });
  }

  private planView(p: SubscriptionPlan) {
    return {
      id: p.id,
      code: p.code,
      version: p.version,
      name: p.name,
      tier: p.tier,
      billingInterval: p.billingInterval,
      price: Money.ofSantim(p.price).toJSON(),
      limits: p.limits,
      isActive: p.isActive,
    };
  }

  private subscriptionView(s: Subscription & { plan: SubscriptionPlan }) {
    return {
      id: s.id,
      status: s.status,
      plan: this.planView(s.plan),
      currentPeriodStart: s.currentPeriodStart,
      currentPeriodEnd: s.currentPeriodEnd,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      cancelledAt: s.cancelledAt,
      createdAt: s.createdAt,
    };
  }

  private invoiceView(i: Invoice) {
    return {
      id: i.id,
      number: i.number,
      subscriptionId: i.subscriptionId,
      periodStart: i.periodStart,
      periodEnd: i.periodEnd,
      subtotal: Money.ofSantim(i.subtotal).toJSON(),
      taxAmount: Money.ofSantim(i.taxAmount).toJSON(),
      total: Money.ofSantim(i.total).toJSON(),
      status: i.status,
      dueAt: i.dueAt,
      paidAt: i.paidAt,
      lines: i.lines,
      createdAt: i.createdAt,
    };
  }
}
