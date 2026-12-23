import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  OffPlatformMethod,
  Payout,
  PayoutApproval,
  PayoutRequest,
  PayoutRequestStatus,
  Prisma,
} from '@prisma/client';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { displayNameOf, lockGroupRow, VISIBLE_MEMBERSHIP } from '../../ekub/application/group-access';
import { isKnownPrismaError } from '../../ekub/application/groups.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { offplatformPayout } from '../../ledger/domain/templates';
import { eligible, failedChecks } from '../domain/eligibility';
import { PayoutEligibility } from './eligibility.service';
import { PayoutExecution } from './payout-execution';
import { PayoutRecords } from './payout-records';
import { RoundProgress } from './round-progress';

const DISPUTE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DISPUTE_SLA_HOURS = 72;

type RequestRow = PayoutRequest & {
  approvals: PayoutApproval[];
  payouts: Array<
    Payout & {
      paymentTransaction: { reference: string; providerReference: string | null; status: string } | null;
    }
  >;
  recipient: { userId: string; user: { profile: Parameters<typeof displayNameOf>[0] } };
  round: { roundNumber: number };
};

const REQUEST_INCLUDE = {
  approvals: { orderBy: { createdAt: 'asc' } },
  payouts: {
    orderBy: { attemptNumber: 'asc' },
    include: { paymentTransaction: { select: { reference: true, providerReference: true, status: true } } },
  },
  recipient: { select: { userId: true, user: { select: { profile: true } } } },
  round: { select: { roundNumber: true } },
} satisfies Prisma.PayoutRequestInclude;

export interface TrackingDeclaration {
  method: OffPlatformMethod;
  handedOverAt: Date;
  note?: string;
}

/** Payout requests, approvals and recipient confirmation (docs/05 §10, docs/07 §4). */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly eligibility: PayoutEligibility,
    private readonly records: PayoutRecords,
    private readonly rounds: RoundProgress,
    private readonly execution: PayoutExecution,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  // ---------------------------------------------------------------- customer

  async eligibilityFor(principal: Principal, roundId: string) {
    const round = await this.prisma.round.findUnique({ where: { id: roundId }, select: { groupId: true } });
    if (!round) throw new AppError('NOT_FOUND');
    await this.requireGroupRole(round.groupId, principal.userId, ['ORGANIZER', 'GROUP_ADMIN']);
    const ev = await this.eligibility.evaluate(this.prisma, roundId);
    const recipient = ev.recipient
      ? await this.prisma.user.findUnique({ where: { id: ev.recipient.userId }, select: { profile: true } })
      : null;
    return {
      roundId,
      eligible: eligible(ev.checks),
      recipient: ev.recipient
        ? { membershipId: ev.recipient.id, displayName: displayNameOf(recipient?.profile) }
        : null,
      amount: ev.amount.toJSON(),
      checks: ev.checks,
      evaluatedAt: ev.evaluatedAt,
    };
  }

  /** The organizer requests the round's payout; amount and recipient come from the server. */
  async request(
    principal: Principal,
    input: { roundId: string; declaration?: TrackingDeclaration },
    client: ClientInfo,
  ) {
    const round0 = await this.prisma.round.findUnique({
      where: { id: input.roundId },
      select: { groupId: true },
    });
    if (!round0) throw new AppError('NOT_FOUND');
    try {
      const requestId = await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, round0.groupId);
        await this.requireGroupRole(round0.groupId, principal.userId, ['ORGANIZER'], tx);
        const live = await tx.payoutRequest.findFirst({
          where: { roundId: input.roundId, status: { notIn: ['REJECTED', 'CANCELLED', 'FAILED'] } },
          select: { id: true },
        });
        if (live) throw new AppError('PAYOUT_ALREADY_REQUESTED', undefined, { payoutRequestId: live.id });

        const ev = await this.eligibility.evaluate(tx, input.roundId);
        if (ev.collector === 'RECIPIENT_DIRECT') {
          throw new AppError('PAYOUT_NOT_APPLICABLE', 'Members pay the recipient directly in this group');
        }
        if (ev.collector === 'COMPANY') {
          throw new AppError('PAYOUT_NOT_APPLICABLE', 'Digital Ekub pays out company-managed Ekubs');
        }
        if (!ev.custodial && !input.declaration) {
          throw new AppError('VALIDATION_FAILED', 'Declare how the pool was handed over', {}, [
            { field: 'declaration', code: 'REQUIRED' },
          ]);
        }
        if (!eligible(ev.checks)) {
          throw new AppError('PAYOUT_NOT_ELIGIBLE', undefined, {
            failedChecks: failedChecks(ev.checks),
            checks: ev.checks,
          });
        }
        await this.rounds.toPayoutPending(tx, ev.round);

        const dualAbove = Money.parse(this.config.get('PAYOUT_DUAL_APPROVAL_THRESHOLD')).santim;
        const declaration = input.declaration
          ? { ...input.declaration, handedOverAt: input.declaration.handedOverAt.toISOString() }
          : undefined;
        const req = await tx.payoutRequest.create({
          data: {
            groupId: ev.groupId,
            roundId: input.roundId,
            recipientMembershipId: ev.recipient!.id,
            payoutAccountId: ev.custodial ? ev.payoutAccount!.id : null,
            amount: ev.amount.santim,
            // Tracking: organizer declaration + recipient confirmation are the two parties.
            status: ev.custodial ? 'PENDING_APPROVAL' : 'EXECUTING',
            requestedById: principal.userId,
            requiredApprovals: ev.custodial && ev.amount.santim > dualAbove ? 2 : 1,
            eligibilitySnapshot: this.eligibility.snapshot(
              ev,
              declaration ? { declaration } : {},
            ) as unknown as Prisma.InputJsonValue,
          },
        });
        if (!ev.custodial) {
          await tx.payout.create({
            data: {
              payoutRequestId: req.id,
              attemptNumber: 1,
              status: 'AWAITING_RECIPIENT_CONFIRMATION',
              amount: req.amount,
            },
          });
          await tx.round.update({ where: { id: input.roundId }, data: { payoutAmount: req.amount } });
          await this.rounds.inProgress(tx, input.roundId);
        }
        await this.outbox.add(tx, {
          aggregateType: 'payout_request',
          aggregateId: req.id,
          eventType: ev.custodial ? 'payout.requested' : 'payout.awaiting_recipient_confirmation',
          payload: {
            payoutRequestId: req.id,
            groupId: ev.groupId,
            roundId: input.roundId,
            recipientUserId: ev.recipient!.userId,
            amount: ev.amount.toJSON(),
          },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'payout.requested',
          resourceType: 'payout_request',
          resourceId: req.id,
          groupId: ev.groupId,
          outcome: 'SUCCESS',
          changes: { amount: ev.amount.toDecimalString(), requiredApprovals: req.requiredApprovals },
          ...clientAudit(client),
        });
        return req.id;
      });
      return this.customerView(await this.load(requestId), principal.userId);
    } catch (err) {
      if (isKnownPrismaError(err, 'P2002')) throw new AppError('PAYOUT_ALREADY_REQUESTED');
      throw err;
    }
  }

  async cancel(principal: Principal, requestId: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.payoutRequest.findUnique({ where: { id: requestId } });
      if (!found) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.groupId);
      const req = await this.records.lockRequest(tx, requestId);
      if (req.requestedById !== principal.userId) throw new AppError('NOT_FOUND');
      const approvals = await tx.payoutApproval.count({ where: { payoutRequestId: req.id } });
      if (req.status !== 'PENDING_APPROVAL' || approvals > 0) throw new AppError('PAYOUT_STATE_INVALID');
      await this.records.moveRequest(tx, req, 'CANCELLED', { decidedAt: this.clock.now() });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'payout.cancelled',
        resourceType: 'payout_request',
        resourceId: req.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
    return this.customerView(await this.load(requestId), principal.userId);
  }

  async get(principal: Principal, requestId: string) {
    const row = await this.prisma.payoutRequest.findUnique({
      where: { id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!row) throw new AppError('NOT_FOUND');
    if (row.recipient.userId !== principal.userId) {
      await this.requireGroupRole(
        row.groupId,
        principal.userId,
        ['ORGANIZER', 'GROUP_ADMIN'],
        undefined,
        true,
      );
    }
    return this.customerView(row, principal.userId);
  }

  async listForGroup(principal: Principal, groupId: string) {
    const m = await this.prisma.membership.findFirst({
      where: { groupId, userId: principal.userId, status: { in: VISIBLE_MEMBERSHIP } },
    });
    if (!m) throw new AppError('NOT_FOUND');
    const privileged = m.role === 'ORGANIZER' || m.role === 'GROUP_ADMIN';
    const rows = await this.prisma.payoutRequest.findMany({
      where: { groupId, ...(privileged ? {} : { recipientMembershipId: m.id }) },
      include: REQUEST_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => this.customerView(r, principal.userId));
  }

  /** TRACKING: the recipient confirms (or denies) receiving the pool from the organizer. */
  async confirmReceipt(
    principal: Principal,
    requestId: string,
    input: {
      decision: 'CONFIRM' | 'DENY';
      receivedAmount?: string;
      receivedAt?: Date;
      method?: OffPlatformMethod;
      note?: string;
    },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const found = await tx.payoutRequest.findUnique({
        where: { id: requestId },
        include: { recipient: { select: { userId: true } } },
      });
      if (!found || found.recipient.userId !== principal.userId) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.groupId);
      const req = await this.records.lockRequest(tx, requestId);
      const attempt = await tx.payout.findFirst({
        where: { payoutRequestId: req.id, status: 'AWAITING_RECIPIENT_CONFIRMATION' },
      });
      if (req.status !== 'EXECUTING' || !attempt) throw new AppError('PAYOUT_STATE_INVALID');
      const payout = await this.records.lockPayout(tx, attempt.id);

      const received = input.receivedAmount
        ? Money.parse(input.receivedAmount, 'ETB', 'receivedAmount')
        : null;
      const matches = input.decision === 'CONFIRM' && received?.santim === payout.amount;
      if (matches) {
        // A company payout pays the recipient the pot less the platform's fees; the memo book
        // still records the whole pot leaving the group.
        const company = (req.eligibilitySnapshot as { company?: { breakdown: { gross: string } } }).company;
        const posted = await this.ledger.post(
          tx,
          offplatformPayout({
            payoutId: payout.id,
            groupId: req.groupId,
            amount: Money.ofSantim(company ? BigInt(company.breakdown.gross) : payout.amount),
          }),
          { type: 'CUSTOMER', id: principal.userId },
        );
        await this.records.movePayout(tx, payout, 'CONFIRMED', {
          confirmedAt: this.clock.now(),
          recipientConfirmedAt: input.receivedAt ?? this.clock.now(),
          settleLedgerTxnId: posted.id,
        });
        await this.records.moveRequest(tx, req, 'COMPLETED');
        await this.rounds.completeById(tx, req.roundId);
      } else {
        const dispute = await this.openDispute(tx, {
          raisedById: principal.userId,
          groupId: req.groupId,
          roundId: req.roundId,
          payoutId: payout.id,
          category: input.decision === 'DENY' ? 'PAYOUT_NOT_RECEIVED' : 'INCORRECT_AMOUNT',
          description:
            input.decision === 'DENY'
              ? `Recipient reports the pool was not received.${input.note ? ` ${input.note}` : ''}`
              : `Recipient reports receiving ${received?.toDecimalString() ?? 'an unstated amount'} ETB instead of ${Money.ofSantim(payout.amount).toDecimalString()} ETB.`,
        });
        await this.records.movePayout(tx, payout, 'NEEDS_REVIEW', { failureCode: 'RECIPIENT_DISPUTED' });
        const group = await tx.ekubGroup.findUniqueOrThrow({
          where: { id: req.groupId },
          select: { organizerId: true },
        });
        await tx.riskEvent.create({
          data: {
            type: 'TRACKING_PAYOUT_DISPUTED',
            severity: 'MEDIUM',
            subjectUserId: group.organizerId,
            groupId: req.groupId,
            details: { payoutRequestId: req.id, disputeId: dispute.id },
          },
        });
      }
      await this.outbox.add(tx, {
        aggregateType: 'payout',
        aggregateId: payout.id,
        eventType: matches ? 'payout.confirmed' : 'payout.disputed',
        payload: { payoutRequestId: req.id, groupId: req.groupId, roundId: req.roundId },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: matches ? 'payout.receipt_confirmed' : 'payout.receipt_disputed',
        resourceType: 'payout',
        resourceId: payout.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        changes: { decision: input.decision, method: input.method ?? null },
        ...clientAudit(client),
      });
    });
    return this.customerView(await this.load(requestId), principal.userId);
  }

  // ---------------------------------------------------------------- staff

  async adminList(q: { status?: PayoutRequestStatus; limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.payoutRequest.findMany({
      where: { ...(q.status ? { status: q.status } : {}), ...(cursor ? { id: { lt: cursor.id } } : {}) },
      include: REQUEST_INCLUDE,
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.adminView(r),
      (r) => ({ id: r.id }),
    );
  }

  async adminGet(requestId: string) {
    return this.adminView(await this.load(requestId));
  }

  /** Checker approval (docs/05 §10): approver ≠ requester ≠ recipient; eligibility re-evaluated. */
  async approve(staff: Principal, requestId: string, note: string | undefined, client: ClientInfo) {
    const approved = await this.prisma.inTransaction(async (tx) => {
      const req = await this.lockForDecision(tx, requestId);
      await this.assertIndependent(tx, req, staff.userId);
      const ev = await this.eligibility.evaluate(tx, req.roundId);
      if (!eligible(ev.checks) || ev.amount.santim !== req.amount) {
        throw new AppError('PAYOUT_NO_LONGER_ELIGIBLE', undefined, {
          failedChecks: [
            ...failedChecks(ev.checks),
            ...(ev.amount.santim !== req.amount ? ['AMOUNT_CHANGED'] : []),
          ],
        });
      }
      try {
        await tx.payoutApproval.create({
          data: {
            payoutRequestId: req.id,
            approverId: staff.userId,
            decision: 'APPROVE',
            stepUpVerified: true,
            note: note ?? null,
          },
        });
      } catch (err) {
        throw this.makerChecker(err);
      }
      const count = await tx.payoutApproval.count({
        where: { payoutRequestId: req.id, decision: 'APPROVE' },
      });
      const final = count >= req.requiredApprovals;
      if (final)
        await this.records.moveRequest(tx, req, 'APPROVED', {
          decidedAt: this.clock.now(),
          decisionNote: note ?? null,
        });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: final ? 'payout.approved' : 'payout.approval_recorded',
        resourceType: 'payout_request',
        resourceId: req.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        changes: { approvals: count, required: req.requiredApprovals },
        ...clientAudit(client),
      });
      return final;
    });
    // Approval enqueues execution; it never marks anything paid (docs/07 §4.2).
    if (approved) await this.execution.enqueue(requestId);
    return this.adminView(await this.load(requestId));
  }

  async reject(staff: Principal, requestId: string, note: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const req = await this.lockForDecision(tx, requestId);
      await this.assertIndependent(tx, req, staff.userId);
      try {
        await tx.payoutApproval.create({
          data: {
            payoutRequestId: req.id,
            approverId: staff.userId,
            decision: 'REJECT',
            stepUpVerified: true,
            note,
          },
        });
      } catch (err) {
        throw this.makerChecker(err);
      }
      await this.records.moveRequest(tx, req, 'REJECTED', {
        decidedAt: this.clock.now(),
        decisionNote: note,
      });
      await this.outbox.add(tx, {
        aggregateType: 'payout_request',
        aggregateId: req.id,
        eventType: 'payout.rejected',
        payload: { payoutRequestId: req.id, groupId: req.groupId },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'payout.rejected',
        resourceType: 'payout_request',
        resourceId: req.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        reason: note,
        ...clientAudit(client),
      });
    });
    return this.adminView(await this.load(requestId));
  }

  /**
   * A new attempt after a provider-confirmed failure: a fresh request that needs a fresh approval,
   * with the operator as maker (docs/07 §4.2).
   */
  async retry(staff: Principal, requestId: string, client: ClientInfo) {
    const newId = await this.prisma.inTransaction(async (tx) => {
      const found = await tx.payoutRequest.findUnique({ where: { id: requestId } });
      if (!found) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.groupId);
      const req = await this.records.lockRequest(tx, requestId);
      const last = await tx.payout.findFirst({
        where: { payoutRequestId: req.id },
        orderBy: { attemptNumber: 'desc' },
        include: { paymentTransaction: true },
      });
      const confirmedFailure = last?.status === 'FAILED' && last.paymentTransaction?.status === 'FAILED';
      if (req.status !== 'FAILED' || !confirmedFailure) {
        throw new AppError('PAYOUT_STATE_INVALID', 'Retry needs a provider-confirmed failure');
      }
      const live = await tx.payoutRequest.count({
        where: { roundId: req.roundId, status: { notIn: ['REJECTED', 'CANCELLED', 'FAILED'] } },
      });
      if (live > 0) throw new AppError('PAYOUT_ALREADY_REQUESTED');
      const ev = await this.eligibility.evaluate(tx, req.roundId);
      if (!eligible(ev.checks)) {
        throw new AppError('PAYOUT_NOT_ELIGIBLE', undefined, {
          failedChecks: failedChecks(ev.checks),
          checks: ev.checks,
        });
      }
      const dualAbove = Money.parse(this.config.get('PAYOUT_DUAL_APPROVAL_THRESHOLD')).santim;
      const created = await tx.payoutRequest.create({
        data: {
          groupId: req.groupId,
          roundId: req.roundId,
          recipientMembershipId: ev.recipient!.id,
          payoutAccountId: ev.payoutAccount!.id,
          amount: ev.amount.santim,
          status: 'PENDING_APPROVAL',
          requestedById: staff.userId,
          requiredApprovals: ev.amount.santim > dualAbove ? 2 : 1,
          eligibilitySnapshot: this.eligibility.snapshot(ev, {
            retryOf: req.id,
          }) as unknown as Prisma.InputJsonValue,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'payout.retry_requested',
        resourceType: 'payout_request',
        resourceId: created.id,
        groupId: req.groupId,
        outcome: 'SUCCESS',
        changes: { retryOf: req.id },
        ...clientAudit(client),
      });
      return created.id;
    });
    return this.adminView(await this.load(newId));
  }

  // ---------------------------------------------------------------- internals

  /**
   * Staff decision on a disputed tracking payout (docs/07 §5, disputes): CONFIRM_PAID when the
   * evidence shows the organizer paid the recipient off-platform, VOID when it did not happen.
   * Runs inside the dispute-resolution transaction.
   */
  async resolveTrackingDispute(
    tx: Tx,
    payoutId: string,
    action: 'CONFIRM_PAID' | 'VOID',
    staffId: string,
  ): Promise<void> {
    const found = await tx.payout.findUnique({ where: { id: payoutId }, select: { payoutRequestId: true } });
    if (!found) throw new AppError('NOT_FOUND');
    const head = await tx.payoutRequest.findUniqueOrThrow({ where: { id: found.payoutRequestId } });
    await lockGroupRow(tx, head.groupId);
    const req = await this.records.lockRequest(tx, head.id);
    const payout = await this.records.lockPayout(tx, payoutId);
    if (
      payout.status !== 'NEEDS_REVIEW' ||
      payout.failureCode !== 'RECIPIENT_DISPUTED' ||
      req.status !== 'EXECUTING'
    ) {
      throw new AppError('DISPUTE_ACTION_INVALID', 'The payout is not a disputed off-platform payout');
    }
    const now = this.clock.now();
    if (action === 'CONFIRM_PAID') {
      const posted = await this.ledger.post(
        tx,
        offplatformPayout({
          payoutId: payout.id,
          groupId: req.groupId,
          amount: Money.ofSantim(payout.amount),
        }),
        { type: 'STAFF', id: staffId },
      );
      await this.records.movePayout(tx, payout, 'CONFIRMED', {
        confirmedAt: now,
        settleLedgerTxnId: posted.id,
      });
      await this.records.moveRequest(tx, req, 'COMPLETED');
      await this.rounds.completeById(tx, req.roundId);
    } else {
      await this.records.movePayout(tx, payout, 'FAILED', { failedAt: now, failureCode: 'DISPUTE_VOIDED' });
      await this.records.moveRequest(tx, req, 'FAILED');
      await this.rounds.backToPending(tx, req.roundId);
    }
    await this.outbox.add(tx, {
      aggregateType: 'payout',
      aggregateId: payout.id,
      eventType: action === 'CONFIRM_PAID' ? 'payout.confirmed' : 'payout.failed',
      payload: { payoutRequestId: req.id, groupId: req.groupId, roundId: req.roundId, via: 'DISPUTE' },
    });
    await this.audit.record(tx, {
      actorType: 'STAFF',
      actorId: staffId,
      action: action === 'CONFIRM_PAID' ? 'payout.dispute_confirmed_paid' : 'payout.dispute_voided',
      resourceType: 'payout',
      resourceId: payout.id,
      groupId: req.groupId,
      outcome: 'SUCCESS',
    });
  }

  private async lockForDecision(tx: Tx, requestId: string): Promise<PayoutRequest> {
    const found = await tx.payoutRequest.findUnique({ where: { id: requestId } });
    if (!found) throw new AppError('NOT_FOUND');
    await lockGroupRow(tx, found.groupId);
    const req = await this.records.lockRequest(tx, requestId);
    if (req.status !== 'PENDING_APPROVAL') throw new AppError('PAYOUT_STATE_INVALID');
    const group = await tx.ekubGroup.findUniqueOrThrow({
      where: { id: req.groupId },
      select: { operatingMode: true },
    });
    if (group.operatingMode === 'TRACKING') throw new AppError('PAYOUT_NOT_APPLICABLE');
    return req;
  }

  /** Checked here for a clear error; the payout_approvals trigger enforces it regardless. */
  private async assertIndependent(tx: Tx, req: PayoutRequest, approverId: string): Promise<void> {
    const recipient = await tx.membership.findUniqueOrThrow({
      where: { id: req.recipientMembershipId },
      select: { userId: true },
    });
    const already = await tx.payoutApproval.count({ where: { payoutRequestId: req.id, approverId } });
    if (approverId === req.requestedById || approverId === recipient.userId || already > 0) {
      throw new AppError('MAKER_CHECKER_VIOLATION');
    }
  }

  private makerChecker(err: unknown): unknown {
    const message = err instanceof Error ? err.message : '';
    if (/Maker-checker|Conflict of interest/.test(message) || isKnownPrismaError(err, 'P2002')) {
      return new AppError('MAKER_CHECKER_VIOLATION');
    }
    return err;
  }

  private async requireGroupRole(
    groupId: string,
    userId: string,
    roles: Array<'ORGANIZER' | 'GROUP_ADMIN'>,
    db: Tx | PrismaService = this.prisma,
    hideAsNotFound = false,
  ): Promise<void> {
    const m = await db.membership.findFirst({
      where: { groupId, userId, status: { in: VISIBLE_MEMBERSHIP } },
    });
    if (!m) throw new AppError('NOT_FOUND');
    if (!(roles as string[]).includes(m.role)) throw new AppError(hideAsNotFound ? 'NOT_FOUND' : 'FORBIDDEN');
  }

  private async openDispute(
    tx: Tx,
    d: {
      raisedById: string;
      groupId: string;
      roundId: string;
      payoutId: string;
      category: 'PAYOUT_NOT_RECEIVED' | 'INCORRECT_AMOUNT';
      description: string;
    },
  ) {
    let code = 'DSP-';
    for (let i = 0; i < 8; i++) code += DISPUTE_ALPHABET[randomInt(DISPUTE_ALPHABET.length)];
    const group = await tx.ekubGroup.findUniqueOrThrow({
      where: { id: d.groupId },
      select: { organizerId: true },
    });
    const dispute = await tx.dispute.create({
      data: {
        referenceCode: code,
        raisedById: d.raisedById,
        respondentId: group.organizerId !== d.raisedById ? group.organizerId : null,
        groupId: d.groupId,
        roundId: d.roundId,
        payoutId: d.payoutId,
        category: d.category,
        priority: 'HIGH',
        description: d.description.slice(0, 5000),
        slaDueAt: addHours(this.clock.now(), DISPUTE_SLA_HOURS),
      },
    });
    await this.outbox.add(tx, {
      aggregateType: 'dispute',
      aggregateId: dispute.id,
      eventType: 'dispute.opened',
      payload: { groupId: d.groupId, category: d.category, source: 'PAYOUT_RECEIPT' },
    });
    return dispute;
  }

  private load(requestId: string): Promise<RequestRow> {
    return this.prisma.payoutRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: REQUEST_INCLUDE,
    });
  }

  private baseView(r: RequestRow) {
    return {
      id: r.id,
      groupId: r.groupId,
      roundId: r.roundId,
      roundNumber: r.round.roundNumber,
      recipient: {
        membershipId: r.recipientMembershipId,
        displayName: displayNameOf(r.recipient.user.profile),
      },
      amount: Money.ofSantim(r.amount).toJSON(),
      status: r.status,
      requiredApprovals: r.requiredApprovals,
      eligibilitySnapshot: r.eligibilitySnapshot,
      decisionNote: r.decisionNote,
      decidedAt: r.decidedAt,
      createdAt: r.createdAt,
      attempts: r.payouts.map((p) => ({
        id: p.id,
        attemptNumber: p.attemptNumber,
        status: p.status,
        amount: Money.ofSantim(p.amount).toJSON(),
        paymentReference: p.paymentTransaction?.reference ?? null,
        providerReferenceMasked: p.paymentTransaction?.providerReference
          ? `****${p.paymentTransaction.providerReference.slice(-4)}`
          : null,
        submittedAt: p.submittedAt,
        confirmedAt: p.confirmedAt,
        failedAt: p.failedAt,
        failureCode: p.failureCode,
        recipientConfirmedAt: p.recipientConfirmedAt,
      })),
    };
  }

  /** Customers see the approver's role, never their identity (docs/05 §10). */
  private customerView(r: RequestRow, viewerId: string) {
    const recipient = r.recipient.userId === viewerId;
    const awaiting = r.payouts.some((p) => p.status === 'AWAITING_RECIPIENT_CONFIRMATION');
    return {
      ...this.baseView(r),
      approvals: r.approvals.map((a) => ({
        role: 'FINANCE_APPROVER',
        decision: a.decision,
        createdAt: a.createdAt,
      })),
      allowedActions: [
        ...(recipient && awaiting ? ['CONFIRM_RECEIPT'] : []),
        ...(r.requestedById === viewerId && r.status === 'PENDING_APPROVAL' && r.approvals.length === 0
          ? ['CANCEL']
          : []),
      ],
    };
  }

  private adminView(r: RequestRow) {
    return {
      ...this.baseView(r),
      requestedById: r.requestedById,
      approvals: r.approvals.map((a) => ({
        approverId: a.approverId,
        decision: a.decision,
        note: a.note,
        stepUpVerified: a.stepUpVerified,
        createdAt: a.createdAt,
      })),
    };
  }
}
