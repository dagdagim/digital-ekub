import { Injectable, OnModuleInit } from '@nestjs/common';
import type { FeaturedListing, ManualPayment, ManualPaymentPurpose, Prisma } from '@prisma/client';
import { referenceKey } from '../../../common/domain/pay-to';
import { rateLabel } from '../../../common/domain/platform-fees';
import { trustForUsers } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { addDays, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { ContributionsService } from '../../contributions/application/contributions.service';
import { displayNameOf, lockGroupRow } from '../../ekub/application/group-access';
import { PlatformFeesReader } from '../../ekub/application/platform-fees.reader';
import { ReceivingAccounts } from '../../ekub/application/receiving-accounts';
import { SubscriptionsService } from '../../finance/application/subscriptions.service';
import { FilesService } from '../../files/application/files.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { companyAccounts } from '../../ledger/domain/accounts';
import { companyRevenueReceipt } from '../../ledger/domain/templates';
import { OpsJobs } from '../../operations/application/ops-jobs';

export const MAX_FEATURED_DAYS = 30;

export interface ReportTransfer {
  purpose: ManualPaymentPurpose;
  targetId: string;
  companyAccountId: string;
  amount?: string;
  externalReference?: string;
  evidenceFileId?: string;
  paidAt: Date;
}

/**
 * What organizers pay the company by hand while there is no payment API: a paid plan (its
 * invoice) and a featured listing on Discover. The payer transfers to a company account and
 * reports it with the transaction ID or a screenshot; staff approve (the money is booked as
 * revenue and the plan or listing starts) or reject with a reason the payer sees. The same
 * transaction ID or screenshot can back only one payment, contributions included.
 */
@Injectable()
export class ManualPaymentsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly fees: PlatformFeesReader,
    private readonly receiving: ReceivingAccounts,
    private readonly contributions: ContributionsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly files: FilesService,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly opsJobs: OpsJobs,
  ) {}

  onModuleInit(): void {
    this.opsJobs.register('featured-expiry', { everyMs: 60 * 60_000, run: () => this.expireFeatured() });
  }

  // ---------------------------------------------------------------- featured listings

  /** The price and the organizer's listings for one of their public Ekubs. */
  async featuredFor(principal: Principal, groupId: string) {
    await this.ownPublicGroup(this.prisma, principal.userId, groupId);
    const rate = await this.fees.current('FEATURED_LISTING');
    const listings = await this.prisma.featuredListing.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const payments = await this.paymentsFor(
      'FEATURED_LISTING',
      listings.map((l) => l.id),
    );
    return {
      price: rate
        ? {
            perDay: Money.ofSantim(BigInt(rate.fixedAmount ?? '0')).toJSON(),
            label: rateLabel(rate),
            disclosure: rate.disclosure,
            maxDays: MAX_FEATURED_DAYS,
          }
        : null,
      listings: listings.map((l) => featuredView(l, payments.get(l.id) ?? [])),
    };
  }

  /** Starts a listing awaiting payment; returns the amount and the company accounts to pay. */
  async requestFeatured(principal: Principal, groupId: string, days: number, client: ClientInfo) {
    const listing = await this.prisma.inTransaction(async (tx) => {
      await lockGroupRow(tx, groupId);
      const group = await this.ownPublicGroup(tx, principal.userId, groupId);
      if (group.status !== 'RECRUITING') {
        throw new AppError(
          'VALIDATION_FAILED',
          'Only an Ekub that is looking for members can be featured',
          {},
          [{ field: 'groupId', code: 'NOT_RECRUITING' }],
        );
      }
      const rate = await this.fees.current('FEATURED_LISTING', tx);
      if (!rate || !rate.fixedAmount) {
        throw new AppError('OPERATING_MODE_NOT_AVAILABLE', 'Featured listings are not offered yet');
      }
      if (!(await this.receiving.companyAccountActive(tx))) {
        throw new AppError('OPERATING_MODE_NOT_AVAILABLE', 'Digital Ekub has no receiving account yet');
      }
      const waiting = await tx.featuredListing.findMany({ where: { groupId, status: 'AWAITING_PAYMENT' } });
      for (const w of waiting) {
        const pending = await tx.manualPayment.findFirst({
          where: { purpose: 'FEATURED_LISTING', targetId: w.id, status: 'PENDING' },
          select: { id: true },
        });
        if (pending)
          throw new AppError('PAYMENT_ALREADY_IN_PROGRESS', undefined, { manualPaymentId: pending.id });
        await tx.featuredListing.update({ where: { id: w.id }, data: { status: 'CANCELLED' } });
      }
      const created = await tx.featuredListing.create({
        data: {
          groupId,
          requestedById: principal.userId,
          days,
          amount: BigInt(rate.fixedAmount) * BigInt(days),
          feeScheduleId: rate.scheduleId,
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'featured.requested',
        resourceType: 'featured_listing',
        resourceId: created.id,
        groupId,
        outcome: 'SUCCESS',
        changes: {
          days,
          amount: Money.ofSantim(created.amount).toDecimalString(),
          feeScheduleId: rate.scheduleId,
        },
        ...clientAudit(client),
      });
      return created;
    });
    return {
      listing: featuredView(listing, []),
      payTo: await this.receiving.forCollector('COMPANY', null),
    };
  }

  // ---------------------------------------------------------------- reporting a transfer

  async report(principal: Principal, input: ReportTransfer, client: ClientInfo) {
    const reference = input.externalReference?.trim() || null;
    if (!reference && !input.evidenceFileId) throw new AppError('PROOF_REQUIRED');
    if (!input.amount) {
      throw new AppError('VALIDATION_FAILED', 'Enter the amount you sent', {}, [
        { field: 'amount', code: 'REQUIRED' },
      ]);
    }
    const sent = Money.parse(input.amount, 'ETB', 'amount').santim;
    if (input.paidAt.getTime() > this.clock.now().getTime() + 5 * 60_000) {
      throw new AppError('VALIDATION_FAILED', 'The payment time is in the future', {}, [
        { field: 'paidAt', code: 'IN_FUTURE' },
      ]);
    }
    const mp = await this.prisma
      .inTransaction(async (tx) => {
        const target = await this.lockTarget(tx, input.purpose, input.targetId, principal.userId);
        const busy = await tx.manualPayment.findFirst({
          where: { purpose: input.purpose, targetId: input.targetId, status: 'PENDING' },
          select: { id: true },
        });
        if (busy) throw new AppError('PAYMENT_ALREADY_IN_PROGRESS', undefined, { manualPaymentId: busy.id });
        if (sent !== target.expected) {
          throw new AppError('AMOUNT_MISMATCH', undefined, {
            expected: Money.ofSantim(target.expected).toJSON(),
          });
        }
        const account = await tx.companyAccount.findFirst({
          where: { id: input.companyAccountId, status: 'ACTIVE' },
        });
        if (!account) {
          throw new AppError('VALIDATION_FAILED', 'Choose one of Digital Ekub’s accounts', {}, [
            { field: 'companyAccountId', code: 'NOT_FOUND' },
          ]);
        }
        let evidenceSha256: string | null = null;
        if (input.evidenceFileId) {
          await this.files.requireClean(tx, principal.userId, [input.evidenceFileId], 'ATTESTATION_EVIDENCE');
          evidenceSha256 = (await tx.fileObject.findUniqueOrThrow({ where: { id: input.evidenceFileId } }))
            .sha256;
        }
        const refKey = referenceKey(account.providerCode, reference);
        await this.contributions.assertProofUnused(tx, refKey, evidenceSha256);
        const flags = await this.riskFlags(tx, principal.userId, refKey, evidenceSha256);
        const row = await tx.manualPayment.create({
          data: {
            purpose: input.purpose,
            targetId: input.targetId,
            payerUserId: principal.userId,
            companyAccountId: account.id,
            providerCode: account.providerCode,
            amount: sent,
            externalReference: reference,
            referenceKey: refKey,
            evidenceFileId: input.evidenceFileId ?? null,
            evidenceSha256,
            riskFlags: flags,
            paidAt: input.paidAt,
          },
        });
        if (flags.length) {
          await tx.riskEvent.create({
            data: {
              type: 'SUSPICIOUS_MANUAL_PAYMENT',
              severity: 'MEDIUM',
              subjectUserId: principal.userId,
              details: { manualPaymentId: row.id, flags },
            },
          });
        }
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'manual_payment.reported',
          resourceType: 'manual_payment',
          resourceId: row.id,
          outcome: 'SUCCESS',
          changes: {
            purpose: input.purpose,
            targetId: input.targetId,
            amount: Money.ofSantim(sent).toDecimalString(),
            providerCode: account.providerCode,
            hasReference: Boolean(reference),
            hasEvidence: Boolean(input.evidenceFileId),
            riskFlags: flags,
          },
          ...clientAudit(client),
        });
        return row;
      })
      .catch((err: unknown) => {
        throw duplicate(err) ?? err;
      });
    return payerView(mp);
  }

  async mine(userId: string) {
    const rows = await this.prisma.manualPayment.findMany({
      where: { payerUserId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { data: rows.map(payerView) };
  }

  // ---------------------------------------------------------------- staff

  async staffList(q: { status: 'PENDING' | 'APPROVED' | 'REJECTED'; limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const pending = q.status === 'PENDING';
    const rows = await this.prisma.manualPayment.findMany({
      where: { status: q.status, ...(cursor ? { id: pending ? { gt: cursor.id } : { lt: cursor.id } } : {}) },
      include: { companyAccount: { select: { providerCode: true, accountIdentifierMasked: true } } },
      orderBy: { id: pending ? 'asc' : 'desc' },
      take: q.limit + 1,
    });
    const payerIds = [...new Set(rows.map((r) => r.payerUserId))];
    const [payers, trust, details] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: payerIds } },
        select: { id: true, phoneE164: true, kycLevel: true, profile: true },
      }),
      trustForUsers(this.prisma, payerIds),
      this.targetDetails(rows),
    ]);
    const payer = new Map(payers.map((p) => [p.id, p]));
    return toPage(
      rows,
      q.limit,
      (r) => {
        const u = payer.get(r.payerUserId)!;
        const d = details.get(r.id);
        return {
          ...payerView(r),
          payer: {
            id: u.id,
            name: displayNameOf(u.profile),
            phoneMasked: u.phoneE164 ? maskPhone(u.phoneE164) : null,
            kycLevel: u.kycLevel,
            trust: trust.get(u.id)!,
          },
          expected: d ? Money.ofSantim(d.expected).toJSON() : null,
          target: d?.summary ?? null,
          paidInto: {
            providerCode: r.companyAccount.providerCode,
            accountMasked: r.companyAccount.accountIdentifierMasked,
          },
          riskFlags: r.riskFlags,
          hasEvidence: Boolean(r.evidenceFileId),
        };
      },
      (r) => ({ id: r.id }),
    );
  }

  async evidenceUrl(staff: Principal, id: string, client: ClientInfo) {
    const mp = await this.prisma.manualPayment.findUnique({ where: { id } });
    if (!mp?.evidenceFileId) throw new AppError('NOT_FOUND');
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: mp.evidenceFileId } });
    const ext =
      file.contentType === 'image/png' ? 'png' : file.contentType === 'application/pdf' ? 'pdf' : 'jpg';
    const issued = await this.files.downloadUrl(file, `transfer.${ext}`);
    await this.files.auditStaffDownload(staff.userId, file, client, `manual-payment-evidence:${mp.id}`);
    return issued;
  }

  async decide(
    staff: Principal,
    id: string,
    input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
    client: ClientInfo,
  ) {
    const reason = input.reason?.trim() ?? '';
    if (input.decision === 'REJECT' && reason.length < 3) throw new AppError('REJECTION_REASON_REQUIRED');
    const row = await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM manual_payments WHERE id = ${id}::uuid FOR UPDATE`;
      const mp = await tx.manualPayment.findUnique({ where: { id } });
      if (!mp) throw new AppError('NOT_FOUND');
      if (mp.payerUserId === staff.userId) throw new AppError('MAKER_CHECKER_VIOLATION');
      if (mp.status !== 'PENDING') throw new AppError('CONFLICT', 'This transfer was already decided');
      const now = this.clock.now();
      if (input.decision === 'APPROVE') {
        for (const def of companyAccounts()) await this.ledger.ensureAccount(tx, def);
        if (mp.purpose === 'SUBSCRIPTION_INVOICE') {
          await this.subscriptions.paidByTransfer(tx, mp.targetId, mp.id, staff.userId);
        } else {
          await this.startFeatured(tx, mp, staff.userId);
        }
      }
      const updated = await tx.manualPayment.update({
        where: { id },
        data: {
          status: input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          rejectionReason: input.decision === 'REJECT' ? reason : null,
          reviewedById: staff.userId,
          decidedAt: now,
        },
      });
      if (input.decision === 'REJECT') {
        await this.outbox.add(tx, {
          aggregateType: 'manual_payment',
          aggregateId: mp.id,
          eventType: 'manual_payment.rejected',
          payload: {
            payerUserId: mp.payerUserId,
            purpose: mp.purpose,
            amount: Money.ofSantim(mp.amount).toJSON(),
            reason,
          },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: input.decision === 'APPROVE' ? 'manual_payment.approved' : 'manual_payment.rejected',
        resourceType: 'manual_payment',
        resourceId: mp.id,
        outcome: 'SUCCESS',
        reason: reason || undefined,
        changes: {
          purpose: mp.purpose,
          targetId: mp.targetId,
          amount: Money.ofSantim(mp.amount).toDecimalString(),
          riskFlags: mp.riskFlags,
        },
        ...clientAudit(client),
      });
      return updated;
    });
    return payerView(row);
  }

  /** Hourly: listings past their end are marked expired (Discover already stops showing them). */
  async expireFeatured(): Promise<number> {
    const res = await this.prisma.featuredListing.updateMany({
      where: { status: 'ACTIVE', endsAt: { lte: this.clock.now() } },
      data: { status: 'EXPIRED' },
    });
    return res.count;
  }

  // ---------------------------------------------------------------- internals

  private async startFeatured(tx: Tx, mp: ManualPayment, staffId: string): Promise<void> {
    const listing = await tx.featuredListing.findUniqueOrThrow({ where: { id: mp.targetId } });
    if (listing.status !== 'AWAITING_PAYMENT') {
      throw new AppError('INVOICE_NOT_PAYABLE', 'This listing was cancelled: refund the transfer');
    }
    await lockGroupRow(tx, listing.groupId);
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: listing.groupId } });
    const now = this.clock.now();
    // A second paid listing extends the first rather than overlapping it.
    const startsAt = group.featuredUntil && group.featuredUntil > now ? group.featuredUntil : now;
    const endsAt = addDays(startsAt, listing.days);
    await this.ledger.post(
      tx,
      companyRevenueReceipt({
        manualPaymentId: mp.id,
        purpose: 'FEATURED_LISTING',
        amount: Money.ofSantim(listing.amount),
      }),
      { type: 'STAFF', id: staffId },
    );
    await tx.featuredListing.update({
      where: { id: listing.id },
      data: { status: 'ACTIVE', startsAt, endsAt },
    });
    await tx.ekubGroup.update({ where: { id: group.id }, data: { featuredUntil: endsAt } });
    await this.outbox.add(tx, {
      aggregateType: 'featured_listing',
      aggregateId: listing.id,
      eventType: 'featured.activated',
      payload: { groupId: group.id, userId: listing.requestedById, endsAt: endsAt.toISOString() },
    });
  }

  private async lockTarget(
    tx: Tx,
    purpose: ManualPaymentPurpose,
    targetId: string,
    userId: string,
  ): Promise<{ expected: bigint }> {
    if (purpose === 'SUBSCRIPTION_INVOICE') {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${targetId}::uuid FOR UPDATE`;
      const invoice = await tx.invoice.findUnique({ where: { id: targetId } });
      if (!invoice || invoice.userId !== userId) throw new AppError('NOT_FOUND');
      if (invoice.status !== 'OPEN') throw new AppError('INVOICE_NOT_PAYABLE');
      return { expected: invoice.total };
    }
    await tx.$queryRaw`SELECT id FROM featured_listings WHERE id = ${targetId}::uuid FOR UPDATE`;
    const listing = await tx.featuredListing.findUnique({ where: { id: targetId } });
    if (!listing || listing.requestedById !== userId) throw new AppError('NOT_FOUND');
    if (listing.status !== 'AWAITING_PAYMENT') throw new AppError('INVOICE_NOT_PAYABLE');
    return { expected: listing.amount };
  }

  private async ownPublicGroup(db: Tx | PrismaService, userId: string, groupId: string) {
    const group = await db.ekubGroup.findUnique({ where: { id: groupId } });
    if (!group || group.organizerId !== userId) throw new AppError('NOT_FOUND');
    if (group.visibility !== 'PUBLIC') {
      throw new AppError('VALIDATION_FAILED', 'Only a public Ekub can be featured', {}, [
        { field: 'groupId', code: 'NOT_PUBLIC' },
      ]);
    }
    return group;
  }

  /** Reasons for staff to look twice; never blocking. */
  private async riskFlags(
    tx: Tx,
    payerUserId: string,
    refKey: string | null,
    evidenceSha256: string | null,
  ): Promise<string[]> {
    const flags: string[] = [];
    const rejectedRef =
      refKey &&
      (await tx.contribution.count({ where: { referenceKey: refKey, status: 'REJECTED' } })) +
        (await tx.manualPayment.count({ where: { referenceKey: refKey, status: 'REJECTED' } }));
    if (rejectedRef) flags.push('REFERENCE_REJECTED_BEFORE');
    const rejectedShot =
      evidenceSha256 &&
      (await tx.contribution.count({ where: { evidenceSha256, status: 'REJECTED' } })) +
        (await tx.manualPayment.count({ where: { evidenceSha256, status: 'REJECTED' } }));
    if (rejectedShot) flags.push('SCREENSHOT_REJECTED_BEFORE');
    // Only a screenshot: a re-saved copy of an old one has new bytes, so the statement must decide.
    if (evidenceSha256 && !refKey) flags.push('SCREENSHOT_WITHOUT_TRANSACTION_ID');
    const recent = await tx.manualPayment.count({
      where: { payerUserId, status: 'REJECTED', decidedAt: { gte: addDays(this.clock.now(), -30) } },
    });
    if (recent >= 2) flags.push('RECENT_REJECTIONS');
    return flags;
  }

  private async paymentsFor(purpose: ManualPaymentPurpose, targetIds: string[]) {
    const rows = await this.prisma.manualPayment.findMany({
      where: { purpose, targetId: { in: targetIds } },
      orderBy: { createdAt: 'desc' },
    });
    const out = new Map<string, ManualPayment[]>();
    for (const r of rows) out.set(r.targetId, [...(out.get(r.targetId) ?? []), r]);
    return out;
  }

  private async targetDetails(rows: ManualPayment[]) {
    const out = new Map<string, { expected: bigint; summary: Record<string, unknown> }>();
    const invoiceIds = rows.filter((r) => r.purpose === 'SUBSCRIPTION_INVOICE').map((r) => r.targetId);
    const listingIds = rows.filter((r) => r.purpose === 'FEATURED_LISTING').map((r) => r.targetId);
    const [invoices, listings] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { id: { in: invoiceIds } },
        include: { subscription: { include: { plan: { select: { name: true } } } } },
      }),
      this.prisma.featuredListing.findMany({
        where: { id: { in: listingIds } },
        include: { group: { select: { id: true, name: true } } },
      }),
    ]);
    const inv = new Map(invoices.map((i) => [i.id, i]));
    const lst = new Map(listings.map((l) => [l.id, l]));
    for (const r of rows) {
      const i = inv.get(r.targetId);
      const l = lst.get(r.targetId);
      if (i) {
        out.set(r.id, {
          expected: i.total,
          summary: {
            kind: 'SUBSCRIPTION',
            invoiceNumber: i.number,
            planName: i.subscription.plan.name,
            status: i.status,
          },
        });
      } else if (l) {
        out.set(r.id, {
          expected: l.amount,
          summary: { kind: 'FEATURED_LISTING', group: l.group, days: l.days, status: l.status },
        });
      }
    }
    return out;
  }
}

function payerView(r: ManualPayment) {
  return {
    id: r.id,
    purpose: r.purpose,
    targetId: r.targetId,
    status: r.status,
    amount: Money.ofSantim(r.amount).toJSON(),
    providerCode: r.providerCode,
    externalReference: r.externalReference,
    rejectionReason: r.rejectionReason,
    paidAt: r.paidAt,
    decidedAt: r.decidedAt,
    createdAt: r.createdAt,
  };
}

function featuredView(l: FeaturedListing, payments: ManualPayment[]) {
  return {
    id: l.id,
    groupId: l.groupId,
    days: l.days,
    amount: Money.ofSantim(l.amount).toJSON(),
    status: l.status,
    startsAt: l.startsAt,
    endsAt: l.endsAt,
    payments: payments.map(payerView),
    createdAt: l.createdAt,
  };
}

/** Partial unique indexes on reference / screenshot catch a race the checks cannot. */
function duplicate(err: unknown): AppError | null {
  const e = err as Prisma.PrismaClientKnownRequestError;
  if (e?.code !== 'P2002') return null;
  const target = JSON.stringify(e.meta ?? {});
  return target.includes('evidence')
    ? new AppError('SCREENSHOT_ALREADY_USED')
    : new AppError('TRANSACTION_ID_ALREADY_USED');
}
