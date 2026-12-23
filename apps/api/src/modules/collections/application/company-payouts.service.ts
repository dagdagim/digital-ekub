import { Injectable, OnModuleInit } from '@nestjs/common';
import { ApprovalRequest, FeeKind, PayoutRequest, PayoutRequestStatus, Prisma } from '@prisma/client';
import { companyPayout, PayoutBreakdown, PlatformFees } from '../../../common/domain/platform-fees';
import { trustForUsers, TrustLevel } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { SystemSettings } from '../../administration/application/system-settings';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { displayNameOf, lockGroupRow } from '../../ekub/application/group-access';
import { rulesFromRow } from '../../ekub/domain/rules';
import { ApprovalsService } from '../../finance/application/approvals.service';
import { FilesService } from '../../files/application/files.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { Accounts, companyAccounts } from '../../ledger/domain/accounts';
import { companyPayout as companyPayoutJournal } from '../../ledger/domain/templates';
import { eligible, failedChecks } from '../../payouts/domain/eligibility';
import { PayoutEligibility } from '../../payouts/application/eligibility.service';
import { PayoutRecords } from '../../payouts/application/payout-records';
import { RoundProgress } from '../../payouts/application/round-progress';

const LIVE_REQUEST: { notIn: PayoutRequestStatus[] } = { notIn: ['REJECTED', 'CANCELLED', 'FAILED'] };
const payoutAad = (userId: string) => `payout:${userId}`;

/** What the payout request remembers about a company payout (inside eligibilitySnapshot.company). */
interface CompanySnapshot {
  breakdown: Record<keyof PayoutBreakdown, string>;
  fees: PlatformFees | null;
  trustLevel: TrustLevel;
  serviceFeeDiscountBps: number;
  approvalId: string | null;
}

/**
 * Company-managed payouts (the company holds the members' money). Staff prepare the round's payout
 * — the recipient gets the pot less the platform's fees, all from the rates the members agreed to —
 * a second admin approves large ones, then staff send the money outside the app and record the
 * transfer. The recipient confirms receipt in the app, as in any tracking payout. Every step is
 * audited; the ledger and fee records are written when the money leaves.
 */
@Injectable()
export class CompanyPayoutsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly eligibility: PayoutEligibility,
    private readonly rounds: RoundProgress,
    private readonly records: PayoutRecords,
    private readonly ledger: LedgerService,
    private readonly approvals: ApprovalsService,
    private readonly settings: SystemSettings,
    private readonly files: FilesService,
    private readonly cipher: FieldCipher,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('COMPANY_PAYOUT', {
      // Approval only clears the way: the money is sent, and recorded, by a person afterwards.
      execute: async (_tx, a) => ({
        payoutRequestId: (a.payload as { payoutRequestId: string }).payoutRequestId,
      }),
      rejected: (tx, a) => this.approvalRejected(tx, a),
    });
  }

  // ---------------------------------------------------------------- reads

  /** Company-managed rounds whose payout is due or under way, with the split for each. */
  async queue() {
    const rounds = await this.prisma.round.findMany({
      where: {
        status: {
          in: ['COLLECTING', 'COLLECTION_COMPLETE', 'OVERDUE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS'],
        },
        group: { status: 'ACTIVE' },
        ruleVersion: { contributionCollector: 'COMPANY' },
      },
      orderBy: { scheduledPayoutAt: 'asc' },
      take: 200,
      include: {
        group: { select: { id: true, name: true } },
        recipient: { include: { user: { select: { profile: true } } } },
        payoutRequests: { where: { status: LIVE_REQUEST }, include: { payouts: true } },
      },
    });
    const out = [];
    for (const r of rounds) {
      const req = r.payoutRequests[0] ?? null;
      const unsettled = await this.prisma.contributionObligation.count({
        where: { roundId: r.id, status: { notIn: ['SETTLED', 'WAIVED', 'CANCELLED'] } },
      });
      const snap = req ? companyOf(req) : null;
      out.push({
        roundId: r.id,
        roundNumber: r.roundNumber,
        group: r.group,
        recipient: r.recipient
          ? { membershipId: r.recipient.id, displayName: displayNameOf(r.recipient.user.profile) }
          : null,
        scheduledPayoutAt: r.scheduledPayoutAt,
        unpaidMembers: unsettled,
        stage: !req
          ? unsettled === 0
            ? 'READY'
            : 'COLLECTING'
          : req.status === 'PENDING_APPROVAL'
            ? snap?.approvalId
              ? 'AWAITING_SECOND_APPROVAL'
              : 'READY_TO_SEND'
            : req.status === 'EXECUTING'
              ? 'AWAITING_RECIPIENT'
              : req.status,
        payoutRequestId: req?.id ?? null,
        breakdown: snap ? moneyBreakdown(snap.breakdown) : null,
      });
    }
    return out;
  }

  /** The split for one round, before anything is prepared (what staff will be asked to send). */
  async preview(roundId: string) {
    const ctx = await this.context(this.prisma, roundId);
    return {
      roundId,
      eligible: eligible(ctx.ev.checks) && ctx.account !== null,
      failedChecks: [...failedChecks(ctx.ev.checks), ...(ctx.account ? [] : ['PAYOUT_ACCOUNT_REQUIRED'])],
      trustLevel: ctx.trustLevel,
      breakdown: moneyBreakdown(stringify(ctx.breakdown)),
      needsSecondApproval: ctx.breakdown.net > this.dualAbove(),
      destination: ctx.account
        ? {
            providerCode: ctx.account.providerCode,
            accountMasked: ctx.account.accountIdentifierMasked,
            accountName: ctx.account.accountHolderName,
          }
        : null,
    };
  }

  /**
   * The full account number to send to: only for staff who can execute payouts, only once the
   * payout is cleared to send, and every view is audited.
   */
  async destination(staff: Principal, requestId: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const req = await this.companyRequest(tx, requestId);
      await this.assertClearedToSend(tx, req);
      const account = await tx.payoutAccount.findUniqueOrThrow({ where: { id: req.payoutAccountId! } });
      const recipient = await tx.membership.findUniqueOrThrow({ where: { id: req.recipientMembershipId } });
      const accountNumber = this.cipher.decrypt(account.accountIdentifierEnc, payoutAad(recipient.userId));
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'company_payout.destination_viewed',
        resourceType: 'payout_account',
        resourceId: account.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        changes: { payoutRequestId: req.id },
        ...clientAudit(client),
      });
      return {
        providerCode: account.providerCode,
        accountNumber,
        accountName: account.accountHolderName,
        amount: Money.ofSantim(req.amount).toJSON(),
      };
    });
  }

  // ---------------------------------------------------------------- actions

  /** Staff prepare the payout; above the threshold a second admin must approve before sending. */
  async prepare(staff: Principal, roundId: string, input: { note?: string }, client: ClientInfo) {
    const id = await this.prisma
      .inTransaction(async (tx) => {
        const r0 = await tx.round.findUnique({ where: { id: roundId }, select: { groupId: true } });
        if (!r0) throw new AppError('NOT_FOUND');
        await lockGroupRow(tx, r0.groupId);
        const live = await tx.payoutRequest.findFirst({
          where: { roundId, status: LIVE_REQUEST },
          select: { id: true },
        });
        if (live) throw new AppError('PAYOUT_ALREADY_REQUESTED', undefined, { payoutRequestId: live.id });
        const ctx = await this.context(tx, roundId);
        if (!eligible(ctx.ev.checks) || !ctx.account) {
          throw new AppError('PAYOUT_NOT_ELIGIBLE', undefined, {
            failedChecks: [
              ...failedChecks(ctx.ev.checks),
              ...(ctx.account ? [] : ['PAYOUT_ACCOUNT_REQUIRED']),
            ],
          });
        }
        const pool = await this.ledger.balance(Accounts.custodyPool(ctx.ev.groupId), { db: tx });
        if (pool.santim < ctx.breakdown.gross) {
          throw new AppError('PAYOUT_NOT_ELIGIBLE', 'The company has not booked this money for the group', {
            failedChecks: ['POOL_BALANCE'],
          });
        }
        await this.rounds.toPayoutPending(tx, ctx.ev.round);
        const large = ctx.breakdown.net > this.dualAbove();
        const req = await tx.payoutRequest.create({
          data: {
            groupId: ctx.ev.groupId,
            roundId,
            recipientMembershipId: ctx.ev.recipient!.id,
            payoutAccountId: ctx.account.id,
            amount: ctx.breakdown.net,
            status: 'PENDING_APPROVAL',
            requestedById: staff.userId,
            requiredApprovals: large ? 2 : 1,
            eligibilitySnapshot: {} as Prisma.InputJsonValue,
          },
        });
        const approval = large
          ? await this.approvals.create(tx, {
              type: 'COMPANY_PAYOUT',
              targetType: 'payout_request',
              targetId: req.id,
              payload: { payoutRequestId: req.id, net: Money.ofSantim(ctx.breakdown.net).toDecimalString() },
              reason: input.note?.trim() || `Payout of round ${ctx.ev.round.roundNumber}`,
              requestedById: staff.userId,
            })
          : null;
        const company: CompanySnapshot = {
          breakdown: stringify(ctx.breakdown),
          fees: ctx.fees,
          trustLevel: ctx.trustLevel,
          serviceFeeDiscountBps: ctx.discountBps,
          approvalId: approval?.id ?? null,
        };
        await tx.payoutRequest.update({
          where: { id: req.id },
          data: {
            eligibilitySnapshot: this.eligibility.snapshot(ctx.ev, {
              company,
            }) as unknown as Prisma.InputJsonValue,
          },
        });
        await this.audit.record(tx, {
          actorType: 'STAFF',
          actorId: staff.userId,
          action: 'company_payout.prepared',
          resourceType: 'payout_request',
          resourceId: req.id,
          groupId: ctx.ev.groupId,
          outcome: 'SUCCESS',
          changes: { ...company.breakdown, secondApproval: large },
          ...clientAudit(client),
        });
        return req.id;
      })
      .catch((err: unknown) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError('PAYOUT_ALREADY_REQUESTED');
        }
        throw err;
      });
    return this.view(id);
  }

  /** Staff record the transfer they made; the money has left the company account. */
  async markSent(
    staff: Principal,
    requestId: string,
    input: { providerCode: string; reference?: string; evidenceFileId?: string; note?: string },
    client: ClientInfo,
  ) {
    const reference = input.reference?.trim() || null;
    if (!reference && !input.evidenceFileId) throw new AppError('PROOF_REQUIRED');
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.payoutRequest.findUnique({
        where: { id: requestId },
        select: { groupId: true },
      });
      if (!found) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.groupId);
      const req = await this.companyRequest(tx, requestId);
      await this.assertClearedToSend(tx, req);
      const snap = companyOf(req)!;
      // Nothing may have changed since preparing: same pot, same recipient, still eligible.
      const ctx = await this.context(tx, req.roundId);
      if (!eligible(ctx.ev.checks) || ctx.breakdown.gross.toString() !== snap.breakdown.gross) {
        throw new AppError('PAYOUT_NOT_ELIGIBLE', 'The round changed since the payout was prepared', {
          failedChecks: [...failedChecks(ctx.ev.checks), 'AMOUNT_CHANGED'].filter(Boolean),
        });
      }
      if (input.evidenceFileId) {
        await this.files.requireClean(tx, staff.userId, [input.evidenceFileId], 'ATTESTATION_EVIDENCE');
      }
      const b = parseBreakdown(snap.breakdown);
      const payout = await tx.payout.create({
        data: {
          payoutRequestId: req.id,
          attemptNumber: 1,
          status: 'AWAITING_RECIPIENT_CONFIRMATION',
          amount: req.amount,
          submittedAt: this.clock.now(),
          providerCode: input.providerCode,
          externalReference: reference,
          evidenceFileId: input.evidenceFileId ?? null,
          sentById: staff.userId,
        },
      });
      for (const def of companyAccounts()) await this.ledger.ensureAccount(tx, def);
      const posted = await this.ledger.post(
        tx,
        companyPayoutJournal({
          payoutId: payout.id,
          groupId: req.groupId,
          gross: Money.ofSantim(b.gross),
          net: Money.ofSantim(b.net),
          serviceFee: Money.ofSantim(b.serviceFee - b.serviceFeeDiscount),
          lateFeeShare: Money.ofSantim(b.lateFeeShare),
          guaranteeFund: Money.ofSantim(b.guaranteeFund),
        }),
        { type: 'STAFF', id: staff.userId },
      );
      // The custody journal is found by its source (this payout) and from the fee records; the
      // payout's settle link is the memo entry written when the recipient confirms.
      const fees: Array<[FeeKind, bigint, keyof PlatformFees]> = [
        ['PAYOUT_SERVICE_FEE', b.serviceFee - b.serviceFeeDiscount, 'payoutServiceFee'],
        ['LATE_FEE_SHARE', b.lateFeeShare, 'lateFeeShare'],
        ['GUARANTEE_FUND', b.guaranteeFund, 'guaranteeFund'],
      ];
      for (const [kind, amount, key] of fees) {
        const rate = snap.fees?.[key];
        if (amount <= 0n || !rate) continue;
        await tx.feeRecord.create({
          data: {
            feeScheduleId: rate.scheduleId,
            status: 'COLLECTED',
            amount,
            payoutId: payout.id,
            ledgerTransactionId: posted.id,
            calculationSnapshot: {
              kind,
              rate,
              breakdown: snap.breakdown,
              trustLevel: snap.trustLevel,
              discountBps: snap.serviceFeeDiscountBps,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      }
      // Approved and executing in one transaction: the custody executor sweeps APPROVED requests,
      // and it must never see this one (the company already sent the money by hand).
      await this.records.moveRequest(tx, req, 'APPROVED', { decidedAt: this.clock.now() });
      await this.records.moveRequest(
        tx,
        { ...req, status: 'APPROVED', version: req.version + 1 },
        'EXECUTING',
      );
      await tx.round.update({ where: { id: req.roundId }, data: { payoutAmount: req.amount } });
      await this.rounds.inProgress(tx, req.roundId);
      const recipient = await tx.membership.findUniqueOrThrow({ where: { id: req.recipientMembershipId } });
      await this.outbox.add(tx, {
        aggregateType: 'payout_request',
        aggregateId: req.id,
        eventType: 'payout.awaiting_recipient_confirmation',
        payload: {
          payoutRequestId: req.id,
          groupId: req.groupId,
          roundId: req.roundId,
          recipientUserId: recipient.userId,
          amount: Money.ofSantim(req.amount).toJSON(),
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'company_payout.sent',
        resourceType: 'payout',
        resourceId: payout.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        reason: input.note?.trim() || undefined,
        changes: {
          payoutRequestId: req.id,
          providerCode: input.providerCode,
          reference,
          net: snap.breakdown.net,
        },
        ...clientAudit(client),
      });
    });
    return this.view(requestId);
  }

  /** Staff stop a prepared payout before it is sent (wrong details, a dispute). */
  async cancel(staff: Principal, requestId: string, reason: string, client: ClientInfo) {
    if (reason.trim().length < 3) throw new AppError('REJECTION_REASON_REQUIRED');
    await this.prisma.inTransaction(async (tx) => {
      const req = await this.companyRequest(tx, requestId);
      if (req.status !== 'PENDING_APPROVAL') throw new AppError('PAYOUT_STATE_INVALID');
      await this.records.moveRequest(tx, req, 'CANCELLED', {
        decisionNote: reason.trim(),
        decidedAt: this.clock.now(),
      });
      const approvalId = companyOf(req)?.approvalId;
      if (approvalId) {
        await tx.approvalRequest.updateMany({
          where: { id: approvalId, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'company_payout.cancelled',
        resourceType: 'payout_request',
        resourceId: req.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        reason: reason.trim(),
        ...clientAudit(client),
      });
    });
    return this.view(requestId);
  }

  async view(requestId: string) {
    const req = await this.prisma.payoutRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: { payouts: { orderBy: { attemptNumber: 'desc' }, take: 1 } },
    });
    const snap = companyOf(req);
    const approval = snap?.approvalId
      ? await this.prisma.approvalRequest.findUnique({
          where: { id: snap.approvalId },
          select: { status: true },
        })
      : null;
    const p = req.payouts[0];
    return {
      id: req.id,
      roundId: req.roundId,
      groupId: req.groupId,
      status: req.status,
      amount: Money.ofSantim(req.amount).toJSON(),
      breakdown: snap ? moneyBreakdown(snap.breakdown) : null,
      trustLevel: snap?.trustLevel ?? null,
      secondApproval: snap?.approvalId
        ? { approvalId: snap.approvalId, status: approval?.status ?? 'PENDING' }
        : null,
      payout: p
        ? {
            id: p.id,
            status: p.status,
            providerCode: p.providerCode,
            externalReference: p.externalReference,
            submittedAt: p.submittedAt,
            recipientConfirmedAt: p.recipientConfirmedAt,
          }
        : null,
      createdAt: req.createdAt,
    };
  }

  // ---------------------------------------------------------------- internals

  private async context(db: Tx | PrismaService, roundId: string) {
    const round = await db.round.findUnique({ where: { id: roundId }, include: { ruleVersion: true } });
    if (!round) throw new AppError('NOT_FOUND');
    if (round.ruleVersion.contributionCollector !== 'COMPANY') {
      throw new AppError('PAYOUT_NOT_APPLICABLE', 'The company does not hold this Ekub’s money');
    }
    const ev = await this.eligibility.evaluate(db as Tx, roundId);
    const lateFees = await db.contributionObligation.aggregate({
      where: { roundId, status: 'SETTLED' },
      _sum: { lateFeeDue: true },
    });
    const late = lateFees._sum.lateFeeDue ?? 0n;
    const recipientUserId = ev.recipient?.userId ?? null;
    const trustLevel: TrustLevel = recipientUserId
      ? ((await trustForUsers(db, [recipientUserId])).get(recipientUserId)?.level ?? 'NEW')
      : 'NEW';
    const rewards = await this.settings.get('rewards.trusted_payer', db);
    const discountBps =
      trustLevel === 'EXCELLENT' || trustLevel === 'GOOD' || trustLevel === 'FAIR'
        ? rewards.serviceFeeDiscountBps[trustLevel]
        : 0;
    const fees = rulesFromRow(round.ruleVersion).platformFees ?? null;
    const gross = ev.amount.santim;
    const breakdown = companyPayout({
      contributions: gross - late,
      lateFees: late,
      fees,
      serviceFeeDiscountBps: discountBps,
    });
    const account = recipientUserId
      ? await db.payoutAccount.findFirst({
          where: { userId: recipientUserId, status: 'ACTIVE', disabledAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        })
      : null;
    return { ev, breakdown, fees, trustLevel, discountBps, account };
  }

  private async companyRequest(tx: Tx, requestId: string): Promise<PayoutRequest> {
    const req = await this.records.lockRequest(tx, requestId);
    if (!companyOf(req)) throw new AppError('NOT_FOUND');
    return req;
  }

  private async assertClearedToSend(tx: Tx, req: PayoutRequest) {
    if (req.status !== 'PENDING_APPROVAL') throw new AppError('PAYOUT_STATE_INVALID');
    const approvalId = companyOf(req)!.approvalId;
    if (!approvalId) return;
    const a = await tx.approvalRequest.findUnique({ where: { id: approvalId }, select: { status: true } });
    if (a?.status !== 'EXECUTED' && a?.status !== 'APPROVED') {
      throw new AppError('SECOND_APPROVAL_REQUIRED', undefined, {
        approvalId,
        approvalStatus: a?.status ?? null,
      });
    }
  }

  private async approvalRejected(tx: Tx, a: ApprovalRequest): Promise<void> {
    const { payoutRequestId } = a.payload as { payoutRequestId: string };
    const req = await this.records.lockRequest(tx, payoutRequestId);
    if (req.status !== 'PENDING_APPROVAL') return;
    await this.records.moveRequest(tx, req, 'REJECTED', {
      decisionNote: 'A second admin refused this payout',
      decidedAt: this.clock.now(),
    });
  }

  private dualAbove(): bigint {
    return Money.parse(this.config.get('PAYOUT_DUAL_APPROVAL_THRESHOLD')).santim;
  }
}

function companyOf(req: PayoutRequest): CompanySnapshot | null {
  const s = req.eligibilitySnapshot as { company?: CompanySnapshot } | null;
  return s?.company ?? null;
}

function stringify(b: PayoutBreakdown): Record<keyof PayoutBreakdown, string> {
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, (v as bigint).toString()])) as Record<
    keyof PayoutBreakdown,
    string
  >;
}

function parseBreakdown(b: Record<keyof PayoutBreakdown, string>): PayoutBreakdown {
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, BigInt(v)])) as unknown as PayoutBreakdown;
}

function moneyBreakdown(b: Record<keyof PayoutBreakdown, string>) {
  const m = (k: keyof PayoutBreakdown) => Money.ofSantim(BigInt(b[k])).toJSON();
  return {
    contributions: m('contributions'),
    lateFees: m('lateFees'),
    gross: m('gross'),
    serviceFee: m('serviceFee'),
    serviceFeeDiscount: m('serviceFeeDiscount'),
    lateFeeShare: m('lateFeeShare'),
    guaranteeFund: m('guaranteeFund'),
    net: m('net'),
  };
}
