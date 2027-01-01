import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AttestationDecision,
  AttesterRole,
  ContributionFrequency,
  Contribution,
  ContributionCollector,
  ContributionObligation,
  EkubGroup,
  ObligationStatus,
  OffPlatformMethod,
} from '@prisma/client';
import {
  isKnownProvider,
  isWallet,
  PayTo,
  ReceivingAccount,
  referenceKey,
} from '../../../common/domain/pay-to';
import type Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, Page, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { hmacSha256Hex, safeEqualHex } from '../../../common/security/crypto';
import { addDays, Clock } from '../../../common/time/clock';
import { formatEthiopian } from '../../../common/time/ethiopian-date';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { displayNameOf, isUuid, lockGroupRow, VISIBLE_MEMBERSHIP } from '../../ekub/application/group-access';
import { ReceivingAccounts } from '../../ekub/application/receiving-accounts';
import { FilesService } from '../../files/application/files.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { companyAccounts } from '../../ledger/domain/accounts';
import { companyDeposit, offplatformContribution } from '../../ledger/domain/templates';
import { PaymentsService } from '../../payments/application/payments.service';
import type { NextAction } from '../../payments/infrastructure/providers/provider.port';
import { ProviderRegistry } from '../../payments/infrastructure/providers/provider.registry';
import { AttestationContext, attesterRole, counterpartyFor, paysOwnShare } from '../domain/attesters';
import { ObligationSettlement, PAYABLE } from './obligations';

const BATCH = 200;
const MAX_BACKDATE_DAYS = 60;
/** Statuses in which a transaction ID or screenshot is "used" (a rejected record frees it). */
const LIVE_RECORD: Array<'PENDING_ATTESTATION' | 'CONFIRMED'> = ['PENDING_ATTESTATION', 'CONFIRMED'];

type Actor = { type: 'CUSTOMER' | 'STAFF'; id: string };

type Profile = Parameters<typeof displayNameOf>[0];

type ObligationRow = ContributionObligation & {
  group: Pick<EkubGroup, 'id' | 'name' | 'operatingMode' | 'status' | 'organizerId'> & {
    organizer: { profile: Profile };
  };
  round: {
    roundNumber: number;
    startsAt: Date;
    ruleVersion: {
      contributionCollector: ContributionCollector;
      payTo: unknown;
      frequency: ContributionFrequency;
      paymentsPerRound: number;
    };
    recipient: { userId: string; user: { profile: Profile } } | null;
  };
  membership: { userId: string; user: { profile: Parameters<typeof displayNameOf>[0] } };
  contributions: Array<
    Contribution & { attestations: Array<{ role: string; decision: AttestationDecision }> }
  >;
  payments: Array<{ id: string; status: string; expiresAt: Date | null }>;
};

const OBLIGATION_INCLUDE = {
  group: {
    select: {
      id: true,
      name: true,
      operatingMode: true,
      status: true,
      organizerId: true,
      organizer: { select: { profile: true } },
    },
  },
  round: {
    select: {
      roundNumber: true,
      startsAt: true,
      ruleVersion: {
        select: { contributionCollector: true, payTo: true, frequency: true, paymentsPerRound: true },
      },
      recipient: { select: { userId: true, user: { select: { profile: true } } } },
    },
  },
  membership: { select: { userId: true, user: { select: { profile: true } } } },
  contributions: { orderBy: { createdAt: 'desc' }, take: 1, include: { attestations: true } },
  payments: {
    where: { direction: 'COLLECTION' },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, status: true, expiresAt: true },
  },
} satisfies Prisma.ContributionObligationInclude;

export interface PayInput {
  providerCode: string;
  payerAccount?: string;
  returnUrl?: string;
}

export interface OffPlatformInput {
  /** CASH (organizer-collected only) or derived from providerCode when that is given. */
  method?: OffPlatformMethod;
  /** The wallet or bank used: TELEBIRR, CBE_BIRR, MPESA_ET or BANK:<code>. */
  providerCode?: string;
  /** What the payer says they sent; must equal the amount due. */
  amount?: string;
  paidAt: Date;
  externalReference?: string;
  evidenceFileId?: string;
}

/** Obligations, contributions and their evidence (docs/05 §8, docs/07 §2). */
@Injectable()
export class ContributionsService {
  private readonly logger = new Logger('Contributions');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly obligations: ObligationSettlement,
    private readonly payments: PaymentsService,
    private readonly registry: ProviderRegistry,
    private readonly ledger: LedgerService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly receiving: ReceivingAccounts,
  ) {}

  // ---------------------------------------------------------------- reads

  async listMine(
    principal: Principal,
    q: { status?: ObligationStatus; groupId?: string; dueBefore?: Date; limit: number; cursor?: string },
  ) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.contributionObligation.findMany({
      where: {
        membership: { userId: principal.userId },
        ...(q.status ? { status: q.status } : {}),
        ...(q.groupId ? { groupId: q.groupId } : {}),
        ...(q.dueBefore ? { dueAt: { lt: q.dueBefore } } : {}),
        ...(cursor
          ? {
              OR: [
                { dueAt: { gt: new Date(cursor.k!) } },
                { dueAt: new Date(cursor.k!), id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      include: OBLIGATION_INCLUDE,
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: q.limit + 1,
    });
    const options = await this.registry.collectionOptions();
    const accounts = await this.accountsFor(rows.slice(0, q.limit), principal.userId);
    return toPage(
      rows,
      q.limit,
      (r) => this.view(r, principal.userId, options, accounts.get(r.id) ?? []),
      (r) => ({ k: r.dueAt.toISOString(), id: r.id }),
    );
  }

  async get(principal: Principal, obligationId: string) {
    const row = await this.readable(principal.userId, obligationId);
    const accounts = await this.accountsFor([row], principal.userId);
    return this.view(
      row,
      principal.userId,
      await this.registry.collectionOptions(),
      accounts.get(row.id) ?? [],
    );
  }

  /** Receiving accounts (full numbers) only on the caller's own obligations that can be paid now. */
  private async accountsFor(
    rows: ObligationRow[],
    viewerId: string,
  ): Promise<Map<string, ReceivingAccount[]>> {
    const out = new Map<string, ReceivingAccount[]>();
    const byKey = new Map<string, ReceivingAccount[]>();
    for (const r of rows) {
      const payable = r.group.status === 'ACTIVE' && PAYABLE.includes(r.status);
      if (r.membership.userId !== viewerId || !payable || r.group.operatingMode !== 'TRACKING') continue;
      // Your own share: nothing to send anywhere.
      if (ownShareOf(r)) continue;
      const collector = r.round.ruleVersion.contributionCollector;
      const payTo = (r.round.ruleVersion.payTo ?? null) as PayTo | null;
      const people = { organizerId: r.group.organizerId, recipientUserId: r.round.recipient?.userId ?? null };
      const key = `${collector}:${payTo?.payoutAccountId ?? ''}:${people.organizerId}:${people.recipientUserId}`;
      if (!byKey.has(key))
        byKey.set(key, await this.receiving.forCollector(collector, payTo, undefined, people));
      out.set(r.id, byKey.get(key)!);
    }
    return out;
  }

  /** Organizer / group admin view of a group's obligations. */
  async listForGroup(
    principal: Principal,
    groupId: string,
    q: { roundNumber?: number; status?: ObligationStatus; limit: number; cursor?: string },
  ): Promise<Page<ReturnType<ContributionsService['memberLine']>>> {
    await this.requireGroupRole(groupId, principal.userId);
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.contributionObligation.findMany({
      where: {
        groupId,
        ...(q.roundNumber ? { round: { roundNumber: q.roundNumber } } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(cursor ? { id: { gt: cursor.id } } : {}),
      },
      include: OBLIGATION_INCLUDE,
      orderBy: { id: 'asc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.memberLine(r),
      (r) => ({ id: r.id }),
    );
  }

  /** Off-platform records waiting for the caller's confirmation. */
  async pendingAttestations(principal: Principal) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId: principal.userId, status: { in: VISIBLE_MEMBERSHIP } },
      select: { groupId: true },
    });
    const pending = await this.prisma.contribution.findMany({
      where: {
        status: 'PENDING_ATTESTATION',
        obligation: { groupId: { in: memberships.map((m) => m.groupId) } },
        payerUserId: { not: principal.userId },
      },
      include: {
        obligation: { include: { round: true, group: true } },
        payer: { select: { profile: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    const out = [];
    for (const c of pending) {
      const ctx = await this.attestationContext(this.prisma, c);
      const role = attesterRole(ctx, principal.userId);
      if (!role) continue;
      out.push({
        id: c.id,
        obligationId: c.obligationId,
        group: { id: c.obligation.group.id, name: c.obligation.group.name },
        roundNumber: c.obligation.round.roundNumber,
        payer: displayNameOf(c.payer.profile),
        amount: Money.ofSantim(c.amount).toJSON(),
        method: c.offPlatformMethod,
        providerCode: c.providerCode,
        externalReference: c.externalReference,
        hasEvidence: Boolean(c.evidenceFileId),
        sentTo: await this.sentTo(c.obligation.round.ruleVersionId, ctx),
        riskFlags: c.riskFlags,
        paidAt: c.paidAt,
        recordedAt: c.createdAt,
        attestAs: role,
      });
    }
    return out;
  }

  /** Where the payer was told to send this money (masked), for the person confirming it. */
  private async sentTo(ruleVersionId: string, ctx: AttestationContext) {
    const rv = await this.prisma.ekubRuleVersion.findUniqueOrThrow({
      where: { id: ruleVersionId },
      select: { payTo: true },
    });
    return this.receiving.maskedFor(ctx.collector, (rv.payTo ?? null) as PayTo | null, {
      organizerId: ctx.organizerUserId,
      recipientUserId: ctx.recipientUserId,
    });
  }

  // ---------------------------------------------------------------- custodial: pay

  async pay(
    principal: Principal,
    obligationId: string,
    input: PayInput,
    idempotencyKey: string,
    client: ClientInfo,
  ) {
    const prepared = await this.prisma.inTransaction(async (tx) => {
      const { ob, group } = await this.ownForUpdate(tx, principal.userId, obligationId);
      if (group.operatingMode === 'TRACKING') throw new AppError('OPERATING_MODE_TRACKING');
      this.assertPayable(ob, group);
      if (ob.status === 'PROCESSING') {
        const active = await tx.paymentTransaction.findFirst({
          where: {
            obligationId: ob.id,
            direction: 'COLLECTION',
            status: { in: ['CREATED', 'PENDING_PROVIDER', 'NEEDS_REVIEW'] },
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        throw new AppError('PAYMENT_ALREADY_IN_PROGRESS', undefined, { paymentId: active?.id ?? null });
      }
      if (!PAYABLE.includes(ob.status)) throw new AppError('OBLIGATION_NOT_PAYABLE');
      const provider = await this.registry.get(input.providerCode, tx);
      const payment = await this.payments.create(tx, {
        direction: 'COLLECTION',
        purpose: 'CONTRIBUTION',
        provider: provider.row,
        // Server-computed: the contribution plus any late fee owed (docs/05 §8).
        amount: Money.ofSantim(ob.amountDue + ob.lateFeeDue),
        payerUserId: principal.userId,
        obligationId: ob.id,
        idempotencyScope: `obligation-pay:${principal.userId}`,
        idempotencyKey,
      });
      await this.obligations.toProcessing(tx, ob);
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'contribution.payment_started',
        resourceType: 'contribution_obligation',
        resourceId: ob.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        changes: { paymentId: payment.id, provider: provider.row.code },
        ...clientAudit(client),
      });
      return { paymentId: payment.id, groupName: group.name };
    });

    const res = await this.payments.initiateCollection(prepared.paymentId, {
      payerMsisdn: input.payerAccount,
      returnUrl: input.returnUrl,
      description: `Ekub contribution · ${prepared.groupName}`.slice(0, 100),
    });
    return {
      paymentId: res.payment.id,
      status: res.payment.status,
      nextAction: res.nextAction as NextAction | null,
      expiresAt: res.payment.expiresAt,
    };
  }

  // ---------------------------------------------------------------- tracking: record + attest

  async recordOffPlatform(
    principal: Principal,
    obligationId: string,
    input: OffPlatformInput,
    client: ClientInfo,
  ) {
    const now = this.clock.now();
    if (
      input.paidAt.getTime() > now.getTime() + 5 * 60_000 ||
      input.paidAt < addDays(now, -MAX_BACKDATE_DAYS)
    ) {
      throw new AppError('VALIDATION_FAILED', 'paidAt is outside the allowed window', {}, [
        { field: 'paidAt', code: 'OUT_OF_RANGE' },
      ]);
    }
    const providerCode = input.providerCode?.trim().toUpperCase() || null;
    if (providerCode && !isKnownProvider(providerCode)) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'providerCode', code: 'INVALID' }]);
    }
    const method: OffPlatformMethod = providerCode
      ? isWallet(providerCode)
        ? 'MOBILE_MONEY_P2P'
        : 'BANK_TRANSFER'
      : (input.method ?? 'OTHER');
    const reference = input.externalReference?.trim() || null;
    try {
      const contributionId = await this.prisma.inTransaction(async (tx) => {
        const { ob, group } = await this.ownForUpdate(tx, principal.userId, obligationId);
        if (group.operatingMode !== 'TRACKING') throw new AppError('OPERATING_MODE_CUSTODIAL');
        this.assertPayable(ob, group);
        if (ob.status === 'PROCESSING') throw new AppError('SETTLEMENT_ALREADY_PENDING');
        if (!PAYABLE.includes(ob.status)) throw new AppError('OBLIGATION_NOT_PAYABLE');
        const round = await tx.round.findUniqueOrThrow({
          where: { id: ob.roundId },
          include: {
            ruleVersion: { select: { contributionCollector: true, payTo: true } },
            recipient: { select: { userId: true } },
          },
        });
        const collector = round.ruleVersion.contributionCollector;
        const total = ob.amountDue + ob.lateFeeDue;
        // The organizer paying an organizer-collected Ekub, or the round's recipient their own share:
        // the money stays with them. It is recorded as paid, no proof, nobody asked to confirm it.
        const own = paysOwnShare({
          collector,
          organizerUserId: group.organizerId,
          recipientUserId: round.recipient?.userId ?? null,
          payerUserId: principal.userId,
        });

        // A transfer to a company account must say which wallet or bank it came from; cash is
        // something only a person (organizer or recipient) can receive.
        if (collector === 'COMPANY' && (!providerCode || method === 'CASH')) {
          throw new AppError('VALIDATION_FAILED', 'Choose how you sent the money', {}, [
            { field: 'providerCode', code: 'REQUIRED' },
          ]);
        }
        if (input.amount !== undefined) {
          const sent = Money.parse(input.amount, 'ETB', 'amount').santim;
          if (sent !== total) {
            throw new AppError('AMOUNT_MISMATCH', undefined, { expected: Money.ofSantim(total).toJSON() });
          }
        } else if (providerCode && !own) {
          throw new AppError('VALIDATION_FAILED', 'Enter the amount you sent', {}, [
            { field: 'amount', code: 'REQUIRED' },
          ]);
        }
        if (!own && method !== 'CASH' && !reference && !input.evidenceFileId)
          throw new AppError('PROOF_REQUIRED');

        let evidenceSha256: string | null = null;
        if (input.evidenceFileId) {
          await this.files.requireClean(tx, principal.userId, [input.evidenceFileId], 'ATTESTATION_EVIDENCE');
          evidenceSha256 = (await tx.fileObject.findUniqueOrThrow({ where: { id: input.evidenceFileId } }))
            .sha256;
        }
        const refKey = referenceKey(providerCode ?? method, reference);
        await this.assertProofUnused(tx, refKey, evidenceSha256);
        const flags = own
          ? []
          : await this.riskFlags(tx, {
              payerUserId: principal.userId,
              refKey,
              evidenceSha256,
              paidAt: input.paidAt,
              roundStartsAt: round.startsAt,
              providerCode,
              collector,
              payTo: (round.ruleVersion.payTo ?? null) as PayTo | null,
            });

        const contribution = await tx.contribution.create({
          data: {
            obligationId: ob.id,
            payerUserId: principal.userId,
            amount: total,
            evidenceClass: 'MUTUAL_ATTESTATION',
            status: 'PENDING_ATTESTATION',
            offPlatformMethod: method,
            providerCode,
            externalReference: reference,
            referenceKey: refKey,
            evidenceFileId: input.evidenceFileId ?? null,
            evidenceSha256,
            riskFlags: flags,
            paidAt: input.paidAt,
          },
        });
        await this.obligations.toProcessing(tx, ob);
        if (own) {
          // Confirmed at once by the one it belongs to; members see it as paid.
          await this.decideInTx(
            tx,
            { ...contribution, obligation: ob },
            { type: 'CUSTOMER', id: principal.userId },
            'PAYER',
            { decision: 'CONFIRM', note: 'Own share: the money stays with the payer' },
            client,
          );
          return contribution.id;
        }
        await tx.contributionAttestation.create({
          data: {
            contributionId: contribution.id,
            attesterUserId: principal.userId,
            role: 'PAYER',
            decision: 'CONFIRM',
          },
        });
        if (flags.length) {
          await tx.riskEvent.create({
            data: {
              type: 'SUSPICIOUS_MANUAL_PAYMENT',
              severity: 'MEDIUM',
              subjectUserId: principal.userId,
              groupId: group.id,
              details: { contributionId: contribution.id, flags },
            },
          });
        }
        const ctx = await this.attestationContext(tx, { ...contribution, obligation: ob });
        const cp = counterpartyFor(ctx);
        await this.outbox.add(tx, {
          aggregateType: 'contribution',
          aggregateId: contribution.id,
          eventType: 'contribution.attestation_requested',
          payload: {
            groupId: group.id,
            obligationId: ob.id,
            payerUserId: principal.userId,
            attesterUserId: cp.userId,
            attesterRole: cp.role,
            amount: Money.ofSantim(contribution.amount).toJSON(),
          },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'contribution.recorded_offplatform',
          resourceType: 'contribution',
          resourceId: contribution.id,
          groupId: group.id,
          outcome: 'SUCCESS',
          changes: {
            method,
            providerCode,
            amount: Money.ofSantim(total).toDecimalString(),
            hasReference: Boolean(reference),
            hasEvidence: Boolean(input.evidenceFileId),
            riskFlags: flags,
          },
          ...clientAudit(client),
        });
        return contribution.id;
      });
      return this.recordView(contributionId);
    } catch (err) {
      throw duplicateError(err) ?? err;
    }
  }

  /** The same transaction ID (per wallet or bank) or the same screenshot cannot back two payments. */
  /** A transaction ID or screenshot already behind a live payment (contribution or transfer) is refused. */
  async assertProofUnused(tx: Tx, refKey: string | null, evidenceSha256: string | null): Promise<void> {
    if (refKey) {
      const used =
        (await tx.contribution.count({ where: { referenceKey: refKey, status: { in: LIVE_RECORD } } })) +
        (await tx.manualPayment.count({
          where: { referenceKey: refKey, status: { in: ['PENDING', 'APPROVED'] } },
        }));
      if (used) throw new AppError('TRANSACTION_ID_ALREADY_USED');
    }
    if (evidenceSha256) {
      const used =
        (await tx.contribution.count({ where: { evidenceSha256, status: { in: LIVE_RECORD } } })) +
        (await tx.manualPayment.count({
          where: { evidenceSha256, status: { in: ['PENDING', 'APPROVED'] } },
        }));
      if (used) throw new AppError('SCREENSHOT_ALREADY_USED');
    }
  }

  /** Reasons a reviewer should look twice. They never block the record; they are shown to the approver. */
  private async riskFlags(
    tx: Tx,
    p: {
      payerUserId: string;
      refKey: string | null;
      evidenceSha256: string | null;
      paidAt: Date;
      roundStartsAt: Date;
      providerCode: string | null;
      collector: ContributionCollector;
      payTo: PayTo | null;
    },
  ): Promise<string[]> {
    const flags: string[] = [];
    if (
      p.refKey &&
      (await tx.contribution.count({ where: { referenceKey: p.refKey, status: 'REJECTED' } }))
    ) {
      flags.push('REFERENCE_REJECTED_BEFORE');
    }
    if (
      p.evidenceSha256 &&
      (await tx.contribution.count({ where: { evidenceSha256: p.evidenceSha256, status: 'REJECTED' } }))
    ) {
      flags.push('SCREENSHOT_REJECTED_BEFORE');
    }
    // A bank or wallet transfer proved only by a screenshot: a re-saved copy of an old screenshot
    // has new bytes, so only the statement can tell. Ask the reviewer to check it there.
    if (p.providerCode && p.evidenceSha256 && !p.refKey) flags.push('SCREENSHOT_WITHOUT_TRANSACTION_ID');
    if (p.paidAt < addDays(p.roundStartsAt, -1)) flags.push('PAID_BEFORE_ROUND_OPENED');
    const recentRejections = await tx.contribution.count({
      where: {
        payerUserId: p.payerUserId,
        status: 'REJECTED',
        updatedAt: { gte: addDays(this.clock.now(), -30) },
      },
    });
    if (recentRejections >= 2) flags.push('RECENT_REJECTIONS');
    if (p.providerCode && (p.collector === 'ORGANIZER' || p.collector === 'COMPANY')) {
      const accounts =
        p.collector === 'ORGANIZER'
          ? p.payTo
            ? [p.payTo.providerCode]
            : []
          : (
              await tx.companyAccount.findMany({
                where: { status: 'ACTIVE' },
                select: { providerCode: true },
              })
            ).map((a) => a.providerCode);
      if (accounts.length && !accounts.includes(p.providerCode)) flags.push('NOT_A_RECEIVING_ACCOUNT');
    }
    return flags;
  }

  async attest(
    principal: Principal,
    contributionId: string,
    input: { decision: AttestationDecision; note?: string; reason?: string },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.contribution.findUnique({
        where: { id: contributionId },
        include: { obligation: true },
      });
      if (!found) throw new AppError('NOT_FOUND');
      const groupId = found.obligation.groupId;
      await lockGroupRow(tx, groupId);
      const member = await tx.membership.findFirst({
        where: { groupId, userId: principal.userId, status: { in: VISIBLE_MEMBERSHIP } },
        select: { id: true },
      });
      if (!member) throw new AppError('NOT_FOUND');

      await tx.$queryRaw`SELECT id FROM contributions WHERE id = ${contributionId}::uuid FOR UPDATE`;
      const c = await tx.contribution.findUniqueOrThrow({
        where: { id: contributionId },
        include: { obligation: true },
      });
      const role = attesterRole(await this.attestationContext(tx, c), principal.userId);
      if (!role) throw new AppError('ATTESTATION_NOT_ALLOWED');
      await this.decideInTx(tx, c, { type: 'CUSTOMER', id: principal.userId }, role, input, client);
    });
    return this.recordView(contributionId);
  }

  /** Staff confirm or reject a transfer to a company account (company-managed Ekubs). */
  async staffDecide(
    staff: Principal,
    contributionId: string,
    input: { decision: AttestationDecision; reason?: string },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.contribution.findUnique({
        where: { id: contributionId },
        include: { obligation: true },
      });
      if (!found) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.obligation.groupId);
      await tx.$queryRaw`SELECT id FROM contributions WHERE id = ${contributionId}::uuid FOR UPDATE`;
      const c = await tx.contribution.findUniqueOrThrow({
        where: { id: contributionId },
        include: { obligation: true },
      });
      const cp = counterpartyFor(await this.attestationContext(tx, c));
      if (cp.role !== 'PLATFORM')
        throw new AppError('ATTESTATION_NOT_ALLOWED', 'Only company-managed payments');
      if (c.payerUserId === staff.userId) throw new AppError('MAKER_CHECKER_VIOLATION');
      await this.decideInTx(tx, c, { type: 'STAFF', id: staff.userId }, 'PLATFORM', input, client);
    });
    return this.recordView(contributionId);
  }

  private async decideInTx(
    tx: Tx,
    c: Contribution & { obligation: ContributionObligation },
    actor: Actor,
    role: AttesterRole,
    input: { decision: AttestationDecision; note?: string; reason?: string },
    client: ClientInfo,
  ): Promise<void> {
    const groupId = c.obligation.groupId;
    if (c.status !== 'PENDING_ATTESTATION') throw new AppError('ATTESTATION_CLOSED');
    // A rejection always says why: the payer sees the reason and can fix it or open a dispute.
    const reason = (input.reason ?? input.note ?? '').trim();
    if (input.decision === 'DENY' && reason.length < 3) throw new AppError('REJECTION_REASON_REQUIRED');

    await tx.contributionAttestation.create({
      data: {
        contributionId: c.id,
        attesterUserId: actor.id,
        role,
        decision: input.decision,
        note: (input.decision === 'DENY' ? reason : input.note?.trim()) || null,
      },
    });
    const ob = await this.obligations.lock(tx, c.obligationId);

    if (input.decision === 'CONFIRM') {
      await this.ledger.ensureGroupAccounts(tx, groupId, false);
      const posted = await this.ledger.post(
        tx,
        offplatformContribution({ contributionId: c.id, groupId, amount: Money.ofSantim(c.amount) }),
        actor,
      );
      // Staff confirmed it reached a company account: that is real money the company now holds for
      // the group, so it is also booked in the custody book.
      if (role === 'PLATFORM') {
        for (const def of companyAccounts()) await this.ledger.ensureAccount(tx, def);
        await this.ledger.ensureGroupAccounts(tx, groupId, true);
        await this.ledger.post(
          tx,
          companyDeposit({ contributionId: c.id, groupId, amount: Money.ofSantim(c.amount) }),
          actor,
        );
      }
      await tx.contribution.update({
        where: { id: c.id },
        data: { status: 'CONFIRMED', confirmedAt: this.clock.now(), ledgerTransactionId: posted.id },
      });
      await this.obligations.settle(tx, ob, c.paidAt);
    } else {
      await tx.contribution.update({
        where: { id: c.id },
        data: { status: 'REJECTED', rejectionReason: reason.slice(0, 500) },
      });
      await this.obligations.release(tx, ob, 'ATTESTATION_DENIED');
    }
    await this.outbox.add(tx, {
      aggregateType: 'contribution',
      aggregateId: c.id,
      eventType: input.decision === 'CONFIRM' ? 'contribution.confirmed' : 'contribution.denied',
      payload: {
        groupId,
        obligationId: c.obligationId,
        payerUserId: c.payerUserId,
        attesterUserId: actor.id,
        ...(input.decision === 'DENY' ? { reason: reason.slice(0, 200) } : {}),
        // DENY: both parties are prompted to open a dispute (docs/05 §8).
        promptDispute: input.decision === 'DENY',
      },
    });
    await this.audit.record(tx, {
      actorType: actor.type,
      actorId: actor.id,
      action: input.decision === 'CONFIRM' ? 'contribution.attested' : 'contribution.denied',
      resourceType: 'contribution',
      resourceId: c.id,
      groupId,
      outcome: 'SUCCESS',
      reason: input.decision === 'DENY' ? reason : undefined,
      changes: {
        role,
        decision: input.decision,
        amount: Money.ofSantim(c.amount).toDecimalString(),
        riskFlags: c.riskFlags,
      },
      ...clientAudit(client),
    });
  }

  /** A 60-second link to the payment screenshot, for whoever must confirm the payment; audited. */
  async evidenceUrl(principal: Principal, contributionId: string, client: ClientInfo) {
    const c = await this.prisma.contribution.findUnique({
      where: { id: contributionId },
      include: { obligation: true, evidenceFile: true },
    });
    if (!c || !c.evidenceFile) throw new AppError('NOT_FOUND');
    const isPayer = c.payerUserId === principal.userId;
    const role = isPayer
      ? 'PAYER'
      : attesterRole(await this.attestationContext(this.prisma, c), principal.userId);
    if (!role) throw new AppError('NOT_FOUND');
    const issued = await this.files.downloadUrl(c.evidenceFile, evidenceFilename(c.evidenceFile.contentType));
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'file.view_url_issued',
      resourceType: 'file',
      resourceId: c.evidenceFile.id,
      groupId: c.obligation.groupId,
      outcome: 'SUCCESS',
      reason: `contribution-evidence:${c.id}:${role}`,
      ...clientAudit(client),
    });
    return issued;
  }

  /** The screenshot's bytes, for the payer and whoever must confirm it; audited. */
  async evidenceFile(principal: Principal, contributionId: string, client: ClientInfo) {
    const c = await this.prisma.contribution.findUnique({
      where: { id: contributionId },
      include: { obligation: true, evidenceFile: true },
    });
    if (!c || !c.evidenceFile) throw new AppError('NOT_FOUND');
    const role =
      c.payerUserId === principal.userId
        ? 'PAYER'
        : attesterRole(await this.attestationContext(this.prisma, c), principal.userId);
    if (!role) throw new AppError('NOT_FOUND');
    const body = await this.files.readForDocument(c.evidenceFile, c.evidenceFile.sizeBytes + 64);
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'file.viewed',
      resourceType: 'file',
      resourceId: c.evidenceFile.id,
      groupId: c.obligation.groupId,
      outcome: 'SUCCESS',
      reason: `contribution-evidence:${c.id}:${role}`,
      ...clientAudit(client),
    });
    return { body, contentType: c.evidenceFile.contentType };
  }

  /** Staff view of a company-collected payment's screenshot; audited. */
  async staffEvidenceUrl(staff: Principal, contributionId: string, client: ClientInfo) {
    const c = await this.prisma.contribution.findUnique({
      where: { id: contributionId },
      include: { evidenceFile: true },
    });
    if (!c || !c.evidenceFile) throw new AppError('NOT_FOUND');
    const issued = await this.files.downloadUrl(c.evidenceFile, evidenceFilename(c.evidenceFile.contentType));
    await this.files.auditStaffDownload(
      staff.userId,
      c.evidenceFile,
      client,
      `contribution-evidence:${c.id}`,
    );
    return issued;
  }

  /** contributions.escalate: records unanswered past the window notify the organizer once. */
  async escalateStaleAttestations(): Promise<number> {
    const days = this.config.get('ATTESTATION_ESCALATION_DAYS');
    const stale = await this.prisma.contribution.findMany({
      where: {
        status: 'PENDING_ATTESTATION',
        createdAt: { lte: addDays(this.clock.now(), -days) },
        // Company-collected payments wait for staff, not the organizer.
        obligation: { round: { ruleVersion: { contributionCollector: { not: 'COMPANY' } } } },
      },
      include: { obligation: { include: { group: true } } },
      take: BATCH,
    });
    let escalated = 0;
    for (const c of stale) {
      if (c.obligation.group.organizerId === c.payerUserId) continue;
      const first = await this.redis.set(`attest-escalated:${c.id}`, '1', 'EX', 90 * 86_400, 'NX');
      if (first !== 'OK') continue;
      await this.prisma.inTransaction((tx) =>
        this.outbox.add(tx, {
          aggregateType: 'contribution',
          aggregateId: c.id,
          eventType: 'contribution.attestation_escalated',
          payload: { groupId: c.obligation.groupId, organizerUserId: c.obligation.group.organizerId },
        }),
      );
      escalated++;
    }
    return escalated;
  }

  // ---------------------------------------------------------------- receipts

  async receipt(principal: Principal, obligationId: string) {
    const row = await this.readable(principal.userId, obligationId);
    const c = await this.prisma.contribution.findFirst({
      where: { obligationId, status: 'CONFIRMED' },
      include: { paymentTransaction: { include: { provider: true } }, payer: { select: { profile: true } } },
    });
    if (!c) throw new AppError('NOT_FOUND', 'No confirmed contribution for this obligation');
    const issuedAt = c.confirmedAt!;
    return {
      receiptNumber: receiptNumber(c.id),
      type: 'CONTRIBUTION',
      issuedAt,
      issuedAtEthiopian: formatEthiopian(issuedAt),
      paidAt: c.paidAt,
      paidAtEthiopian: formatEthiopian(c.paidAt),
      payer: displayNameOf(c.payer.profile),
      group: { id: row.group.id, name: row.group.name },
      roundNumber: row.round.roundNumber,
      amount: Money.ofSantim(c.amount).toJSON(),
      evidenceClass: c.evidenceClass,
      method: c.offPlatformMethod ?? c.paymentTransaction?.provider.code ?? null,
      paymentReference: c.paymentTransaction?.reference ?? null,
      providerReferenceMasked: maskRef(c.paymentTransaction?.providerReference ?? c.externalReference),
      ledgerTransactionId: c.ledgerTransactionId,
      verificationPath: `/api/v1/receipts/verify/${this.receiptToken(c.id)}`,
    };
  }

  /** Public: validity only, no personal data (docs/07 §6). */
  async verifyReceipt(token: string) {
    const [id, sig] = token.split('.');
    const invalid = {
      valid: false,
      receiptNumber: null,
      type: null,
      status: null,
      amount: null,
      issuedAt: null,
    };
    if (
      !id ||
      !sig ||
      !isUuid(id) ||
      !/^[0-9a-f]{32}$/.test(sig) ||
      !safeEqualHex(sig, this.receiptSignature(id))
    ) {
      return invalid;
    }
    const c = await this.prisma.contribution.findUnique({ where: { id } });
    if (!c || !c.confirmedAt) return invalid;
    return {
      valid: c.status === 'CONFIRMED',
      receiptNumber: receiptNumber(c.id),
      type: 'CONTRIBUTION',
      status: c.status,
      amount: Money.ofSantim(c.amount).toJSON(),
      issuedAt: c.confirmedAt,
    };
  }

  receiptToken(contributionId: string): string {
    return `${contributionId}.${this.receiptSignature(contributionId)}`;
  }

  // ---------------------------------------------------------------- internals

  private receiptSignature(id: string): string {
    return hmacSha256Hex(this.config.hmacPepper, `receipt:v1:${id}`).slice(0, 32);
  }

  private assertPayable(ob: ContributionObligation, group: Pick<EkubGroup, 'status'>): void {
    if (ob.status === 'SETTLED' || ob.status === 'WAIVED') throw new AppError('OBLIGATION_ALREADY_SETTLED');
    if (group.status !== 'ACTIVE') throw new AppError('OBLIGATION_NOT_PAYABLE', 'The group is not active');
  }

  /** Owner-only obligation under the lock order group → obligation. */
  private async ownForUpdate(tx: Tx, userId: string, obligationId: string) {
    const found = await tx.contributionObligation.findUnique({
      where: { id: obligationId },
      include: { membership: { select: { userId: true } } },
    });
    if (!found || found.membership.userId !== userId) throw new AppError('NOT_FOUND');
    await lockGroupRow(tx, found.groupId);
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: found.groupId } });
    const ob = await this.obligations.lock(tx, obligationId);
    return { ob, group };
  }

  /** Owner, or the group's ORGANIZER / GROUP_ADMIN; anyone else gets 404. */
  private async readable(userId: string, obligationId: string): Promise<ObligationRow> {
    const row = await this.prisma.contributionObligation.findUnique({
      where: { id: obligationId },
      include: OBLIGATION_INCLUDE,
    });
    if (!row) throw new AppError('NOT_FOUND');
    if (row.membership.userId === userId) return row;
    const admin = await this.prisma.membership.findFirst({
      where: {
        groupId: row.groupId,
        userId,
        role: { in: ['ORGANIZER', 'GROUP_ADMIN'] },
        status: { in: VISIBLE_MEMBERSHIP },
      },
    });
    if (!admin) throw new AppError('NOT_FOUND');
    return row;
  }

  private async requireGroupRole(groupId: string, userId: string): Promise<void> {
    const m = await this.prisma.membership.findFirst({
      where: { groupId, userId, status: { in: VISIBLE_MEMBERSHIP } },
    });
    if (!m) throw new AppError('NOT_FOUND');
    if (m.role !== 'ORGANIZER' && m.role !== 'GROUP_ADMIN') throw new AppError('FORBIDDEN');
  }

  private async attestationContext(
    db: Tx | PrismaService,
    c: Pick<Contribution, 'payerUserId' | 'createdAt'> & {
      obligation: Pick<ContributionObligation, 'groupId' | 'roundId'>;
    },
  ): Promise<AttestationContext> {
    const round = await db.round.findUniqueOrThrow({
      where: { id: c.obligation.roundId },
      include: {
        ruleVersion: { select: { contributionCollector: true } },
        recipient: { select: { userId: true } },
      },
    });
    const group = await db.ekubGroup.findUniqueOrThrow({
      where: { id: c.obligation.groupId },
      select: { organizerId: true },
    });
    const active = await db.membership.findMany({
      where: { groupId: c.obligation.groupId, status: 'ACTIVE' },
      select: { userId: true },
    });
    return {
      payerUserId: c.payerUserId,
      organizerUserId: group.organizerId,
      collector: round.ruleVersion.contributionCollector,
      recipientUserId: round.recipient?.userId ?? null,
      activeMemberUserIds: active.map((m) => m.userId),
      recordedAt: c.createdAt,
      now: this.clock.now(),
      escalationDays: this.config.get('ATTESTATION_ESCALATION_DAYS'),
    };
  }

  private async recordView(contributionId: string) {
    const c = await this.prisma.contribution.findUniqueOrThrow({
      where: { id: contributionId },
      include: { attestations: { orderBy: { createdAt: 'asc' } }, obligation: true },
    });
    const ctx = await this.attestationContext(this.prisma, c);
    const cp = counterpartyFor(ctx);
    return {
      id: c.id,
      obligationId: c.obligationId,
      status: c.status,
      evidenceClass: c.evidenceClass,
      amount: Money.ofSantim(c.amount).toJSON(),
      method: c.offPlatformMethod,
      providerCode: c.providerCode,
      externalReference: c.externalReference,
      hasEvidence: Boolean(c.evidenceFileId),
      rejectionReason: c.rejectionReason,
      paidAt: c.paidAt,
      confirmedAt: c.confirmedAt,
      awaiting: c.status === 'PENDING_ATTESTATION' ? [cp.role] : [],
      attestations: c.attestations.map((a) => ({
        role: a.role,
        decision: a.decision,
        createdAt: a.createdAt,
      })),
    };
  }

  private view(
    r: ObligationRow,
    viewerId: string,
    options: Array<{ providerCode: string; displayName: string }>,
    receivingAccounts: ReceivingAccount[] = [],
  ) {
    const owner = r.membership.userId === viewerId;
    const custodial = r.group.operatingMode !== 'TRACKING';
    const latest = r.contributions[0] ?? null;
    const payment = r.payments[0] ?? null;
    const payable = r.group.status === 'ACTIVE' && PAYABLE.includes(r.status);
    const actions: string[] = [];
    if (owner && payable) actions.push(custodial ? 'PAY' : 'RECORD_OFF_PLATFORM_PAYMENT');
    if (r.status === 'SETTLED') actions.push('VIEW_RECEIPT');
    return {
      id: r.id,
      group: { id: r.group.id, name: r.group.name },
      roundNumber: r.round.roundNumber,
      // "Week 2 of 4": which of the round's payments this is.
      installmentNumber: r.installmentNumber,
      paymentsPerRound: r.round.ruleVersion.paymentsPerRound,
      frequency: r.round.ruleVersion.frequency,
      status: r.status,
      amountDue: Money.ofSantim(r.amountDue).toJSON(),
      lateFeeDue: Money.ofSantim(r.lateFeeDue).toJSON(),
      totalDue: Money.ofSantim(r.amountDue + r.lateFeeDue).toJSON(),
      opensAt: r.opensAt ?? r.round.startsAt,
      dueAt: r.dueAt,
      graceEndsAt: r.graceEndsAt,
      isLate: r.isLate,
      settledAt: r.settledAt,
      operatingMode: r.group.operatingMode,
      collector: r.round.ruleVersion.contributionCollector,
      receivingAccounts,
      checker: checkerOf(r),
      ownShare: ownShareOf(r),
      settlement: latest
        ? {
            contributionId: latest.id,
            status: latest.status,
            evidenceClass: latest.evidenceClass,
            paidAt: latest.paidAt,
            confirmedAt: latest.confirmedAt,
            // Only the payer and group managers can read an obligation, so the reason is theirs.
            rejectionReason: latest.status === 'REJECTED' ? latest.rejectionReason : null,
          }
        : null,
      payment: payment ? { id: payment.id, status: payment.status, expiresAt: payment.expiresAt } : null,
      paymentOptions:
        custodial && owner && payable
          ? options.map((o) => ({ ...o, customerFee: Money.zero().toJSON() }))
          : [],
      allowedActions: actions,
    };
  }

  private memberLine(r: ObligationRow) {
    return {
      id: r.id,
      roundNumber: r.round.roundNumber,
      membershipId: r.membershipId,
      member: displayNameOf(r.membership.user.profile),
      status: r.status,
      totalDue: Money.ofSantim(r.amountDue + r.lateFeeDue).toJSON(),
      dueAt: r.dueAt,
      isLate: r.isLate,
      settledAt: r.settledAt,
      evidenceClass: r.contributions[0]?.status === 'CONFIRMED' ? r.contributions[0].evidenceClass : null,
    };
  }
}

export function receiptNumber(contributionId: string): string {
  return `RC-${contributionId.replace(/-/g, '').slice(-12).toUpperCase()}`;
}

function maskRef(v: string | null | undefined): string | null {
  if (!v) return null;
  return v.length <= 4 ? '****' : `****${v.slice(-4)}`;
}

function evidenceFilename(contentType: string): string {
  return contentType === 'image/png'
    ? 'payment.png'
    : contentType === 'application/pdf'
      ? 'payment.pdf'
      : 'payment.jpg';
}

/** The partial unique indexes catch a race the checks above cannot. */
function duplicateError(err: unknown): AppError | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return null;
  const target = JSON.stringify(err.meta ?? {});
  if (target.includes('evidence')) return new AppError('SCREENSHOT_ALREADY_USED');
  if (target.includes('reference')) return new AppError('TRANSACTION_ID_ALREADY_USED');
  return null;
}

/** The payer is the person this round's money goes to (see paysOwnShare). */
function ownShareOf(r: ObligationRow): boolean {
  return paysOwnShare({
    collector: r.round.ruleVersion.contributionCollector,
    organizerUserId: r.group.organizerId,
    recipientUserId: r.round.recipient?.userId ?? null,
    payerUserId: r.membership.userId,
  });
}

/** Who checks this member's payment made outside the app, by name where it is one person. */
function checkerOf(r: ObligationRow): { role: string; displayName: string | null } | null {
  if (ownShareOf(r)) return null;
  const cp = counterpartyFor({
    payerUserId: r.membership.userId,
    organizerUserId: r.group.organizerId,
    collector: r.round.ruleVersion.contributionCollector,
    recipientUserId: r.round.recipient?.userId ?? null,
    activeMemberUserIds: [],
    recordedAt: new Date(0),
    now: new Date(0),
    escalationDays: 0,
  });
  if (cp.role === 'PLATFORM') return { role: 'PLATFORM', displayName: null };
  if (cp.userId === null) return { role: 'MEMBER', displayName: null };
  const profile =
    cp.userId === r.round.recipient?.userId ? r.round.recipient.user.profile : r.group.organizer.profile;
  return { role: cp.role, displayName: displayNameOf(profile) };
}
