import { Injectable, OnModuleInit } from '@nestjs/common';
import type {
  Dispute,
  DisputeCategory,
  DisputePriority,
  DisputeStatus,
  NoteVisibility,
  Prisma,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { PermissionService } from '../../access-control/application/permission.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { isKnownPrismaError } from '../../ekub/application/groups.service';
import { FilesService } from '../../files/application/files.service';
import { RefundsService } from '../../finance/application/refunds.service';
import { AlertsService } from '../../operations/application/alerts.service';
import { OpsJobs } from '../../operations/application/ops-jobs';
import { PayoutsService } from '../../payouts/application/payouts.service';

export const OPEN_STATUSES: DisputeStatus[] = [
  'OPEN',
  'ASSIGNED',
  'AWAITING_INFO',
  'UNDER_REVIEW',
  'ESCALATED',
];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_EVIDENCE = 10;
const ESCALATED_SLA_HOURS = 24;
const URGENT: ReadonlySet<DisputeCategory> = new Set(['UNAUTHORISED_TRANSACTION', 'ACCOUNT_ACCESS']);
const BUMP: Record<DisputePriority, DisputePriority> = {
  LOW: 'NORMAL',
  NORMAL: 'HIGH',
  HIGH: 'URGENT',
  URGENT: 'URGENT',
};

export interface OpenDisputeInput {
  category: DisputeCategory;
  description: string;
  groupId?: string;
  roundId?: string;
  contributionId?: string;
  paymentId?: string;
  payoutId?: string;
  evidenceFileIds?: string[];
}

export interface ResolveInput {
  outcome: 'RESOLVED' | 'REJECTED';
  resolutionCode: string;
  summary: string;
  refund?: { paymentId?: string; amount: string; reasonCode: string };
  payoutAction?: 'CONFIRM_PAID' | 'VOID';
}

interface Target {
  groupId: string | null;
  roundId: string | null;
  contributionId: string | null;
  paymentTransactionId: string | null;
  payoutId: string | null;
  respondentId: string | null;
}

/**
 * Disputes (docs/05 §11, docs/07 §5): customers open them about something they are a party to;
 * staff assign, request information, escalate, block payouts and resolve them, with refunds as a
 * maker-checker RefundRequest. Internal notes never reach customers.
 */
@Injectable()
export class DisputesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly files: FilesService,
    private readonly refunds: RefundsService,
    private readonly payouts: PayoutsService,
    private readonly permissions: PermissionService,
    private readonly alerts: AlertsService,
    private readonly opsJobs: OpsJobs,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.opsJobs.register('dispute-sla', { everyMs: 15 * 60_000, run: () => this.escalateOverdue() });
  }

  // ================================================================ customer

  async open(principal: Principal, input: OpenDisputeInput, client: ClientInfo) {
    const evidence = [...new Set(input.evidenceFileIds ?? [])];
    if (evidence.length > MAX_EVIDENCE) throw new AppError('DISPUTE_EVIDENCE_LIMIT');
    try {
      return await this.prisma.inTransaction(async (tx) => {
        // Serialises one user's disputes so the open-dispute limit holds under concurrency.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
        const open = await tx.dispute.count({
          where: { raisedById: principal.userId, status: { in: OPEN_STATUSES } },
        });
        if (open >= this.config.get('DISPUTE_MAX_OPEN_PER_USER')) throw new AppError('DISPUTE_LIMIT_REACHED');
        const target = await this.resolveTarget(tx, principal.userId, input);
        await this.assertNoDuplicate(tx, principal.userId, target);
        if (evidence.length)
          await this.files.requireClean(tx, principal.userId, evidence, 'DISPUTE_EVIDENCE');
        const now = this.clock.now();
        const priority: DisputePriority = URGENT.has(input.category)
          ? 'URGENT'
          : input.category === 'PAYOUT_NOT_RECEIVED'
            ? 'HIGH'
            : 'NORMAL';
        const dispute = await tx.dispute.create({
          data: {
            referenceCode: referenceCode(),
            raisedById: principal.userId,
            ...target,
            category: input.category,
            priority,
            description: input.description.slice(0, 5000),
            slaDueAt: addHours(
              now,
              priority === 'URGENT' ? ESCALATED_SLA_HOURS : this.config.get('DISPUTE_SLA_HOURS'),
            ),
          },
        });
        if (evidence.length) {
          await tx.disputeEvidence.createMany({
            data: evidence.map((fileId) => ({
              disputeId: dispute.id,
              fileId,
              uploadedById: principal.userId,
            })),
          });
        }
        await this.event(tx, dispute, 'OPENED', null, 'OPEN', 'CUSTOMER', principal.userId);
        await this.outbox.add(tx, {
          aggregateType: 'dispute',
          aggregateId: dispute.id,
          eventType: 'dispute.opened',
          payload: { groupId: dispute.groupId, category: dispute.category },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'dispute.opened',
          resourceType: 'dispute',
          resourceId: dispute.id,
          groupId: dispute.groupId,
          outcome: 'SUCCESS',
          changes: { category: dispute.category, evidence: evidence.length },
          ...clientAudit(client),
        });
        return this.customerView(tx, dispute.id, principal.userId);
      });
    } catch (err) {
      if (isKnownPrismaError(err, 'P2002')) throw new AppError('DUPLICATE_OPEN_DISPUTE');
      throw err;
    }
  }

  async listMine(principal: Principal, q: { status?: DisputeStatus; cursor?: string; limit: number }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.dispute.findMany({
      where: {
        OR: [{ raisedById: principal.userId }, { respondentId: principal.userId }],
        ...(q.status && { status: q.status }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (d) => summary(d, principal.userId),
      (d) => ({ id: d.id }),
    );
  }

  async get(principal: Principal, id: string) {
    const d = await this.prisma.dispute.findUnique({ where: { id } });
    if (!d || (d.raisedById !== principal.userId && d.respondentId !== principal.userId)) {
      throw new AppError('NOT_FOUND');
    }
    return this.customerView(this.prisma, id, principal.userId);
  }

  async addEvidence(
    principal: Principal,
    id: string,
    input: { fileId: string; description?: string },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lockAsParty(tx, id, principal.userId);
      this.assertOpen(d);
      const count = await tx.disputeEvidence.count({ where: { disputeId: id } });
      if (count >= MAX_EVIDENCE) throw new AppError('DISPUTE_EVIDENCE_LIMIT');
      await this.files.requireClean(tx, principal.userId, [input.fileId], 'DISPUTE_EVIDENCE');
      const ev = await tx.disputeEvidence.create({
        data: {
          disputeId: id,
          fileId: input.fileId,
          uploadedById: principal.userId,
          description: input.description?.slice(0, 500) ?? null,
        },
      });
      await this.touched(tx, d, principal.userId, 'EVIDENCE_ADDED', client);
      return { id: ev.id, fileId: ev.fileId, description: ev.description, createdAt: ev.createdAt };
    });
  }

  async addMessage(principal: Principal, id: string, body: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lockAsParty(tx, id, principal.userId);
      this.assertOpen(d);
      const note = await tx.disputeNote.create({
        data: {
          disputeId: id,
          authorId: principal.userId,
          visibility: 'PARTICIPANTS',
          body: body.slice(0, 5000),
        },
      });
      // The information staff asked for has arrived: back to review.
      if (d.status === 'AWAITING_INFO') {
        await tx.dispute.update({
          where: { id },
          data: { status: 'UNDER_REVIEW', version: { increment: 1 } },
        });
        await this.event(tx, d, 'STATUS_CHANGED', d.status, 'UNDER_REVIEW', 'CUSTOMER', principal.userId);
      }
      await this.touched(tx, d, principal.userId, 'MESSAGE_ADDED', client);
      return noteView(note, principal.userId);
    });
  }

  async withdraw(principal: Principal, id: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      if (d.raisedById !== principal.userId) throw new AppError('NOT_FOUND');
      this.assertOpen(d);
      await tx.dispute.update({
        where: { id },
        data: {
          status: 'CLOSED',
          resolutionCode: 'WITHDRAWN',
          resolvedAt: this.clock.now(),
          blocksPayout: false,
          version: { increment: 1 },
        },
      });
      await this.event(tx, d, 'WITHDRAWN', d.status, 'CLOSED', 'CUSTOMER', principal.userId);
      await this.outbox.add(tx, {
        aggregateType: 'dispute',
        aggregateId: id,
        eventType: 'dispute.updated',
        payload: { actorUserId: principal.userId, change: 'WITHDRAWN' },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'dispute.withdrawn',
        resourceType: 'dispute',
        resourceId: id,
        groupId: d.groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return this.customerView(tx, id, principal.userId);
    });
  }

  // ================================================================ staff

  async adminList(q: {
    status?: DisputeStatus;
    priority?: DisputePriority;
    category?: DisputeCategory;
    assigneeId?: string;
    groupId?: string;
    overdue?: boolean;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.dispute.findMany({
      where: {
        ...(q.status && { status: q.status }),
        ...(q.priority && { priority: q.priority }),
        ...(q.category && { category: q.category }),
        ...(q.assigneeId && { assigneeId: q.assigneeId }),
        ...(q.groupId && { groupId: q.groupId }),
        ...(q.overdue && { status: { in: OPEN_STATUSES }, slaDueAt: { lt: this.clock.now() } }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (d) => adminSummary(d),
      (d) => ({ id: d.id }),
    );
  }

  async adminGet(id: string, db: Tx | PrismaService = this.prisma) {
    const d = await db.dispute.findUnique({
      where: { id },
      include: {
        notes: { orderBy: { createdAt: 'asc' } },
        evidence: { include: { file: true }, orderBy: { createdAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' } },
        refundRequests: { select: { id: true, status: true, amount: true, createdAt: true } },
      },
    });
    if (!d) throw new AppError('NOT_FOUND');
    return {
      ...adminSummary(d),
      description: d.description,
      raisedById: d.raisedById,
      respondentId: d.respondentId,
      roundId: d.roundId,
      contributionId: d.contributionId,
      paymentId: d.paymentTransactionId,
      payoutId: d.payoutId,
      resolutionCode: d.resolutionCode,
      resolutionSummary: d.resolutionSummary,
      resolvedAt: d.resolvedAt,
      notes: d.notes.map((n) => ({
        id: n.id,
        authorId: n.authorId,
        visibility: n.visibility,
        body: n.body,
        createdAt: n.createdAt,
      })),
      evidence: d.evidence.map((e) => ({
        id: e.id,
        fileId: e.fileId,
        uploadedById: e.uploadedById,
        description: e.description,
        contentType: e.file.contentType,
        sizeBytes: e.file.sizeBytes,
        scanStatus: e.file.scanStatus,
        createdAt: e.createdAt,
      })),
      events: d.events.map((e) => ({
        type: e.type,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actorType: e.actorType,
        actorId: e.actorId,
        createdAt: e.createdAt,
      })),
      refunds: d.refundRequests.map((r) => ({
        id: r.id,
        status: r.status,
        amount: Money.ofSantim(r.amount).toJSON(),
        createdAt: r.createdAt,
      })),
    };
  }

  /** 60-second download link for one evidence file; every issue is audited. */
  async evidenceUrl(staff: Principal, id: string, evidenceId: string, client: ClientInfo) {
    const ev = await this.prisma.disputeEvidence.findFirst({
      where: { id: evidenceId, disputeId: id },
      include: { file: true },
    });
    if (!ev) throw new AppError('NOT_FOUND');
    const link = await this.files.downloadUrl(ev.file, `dispute-evidence-${ev.id}`);
    await this.files.auditStaffDownload(staff.userId, ev.file, client, `dispute:${id}`);
    return link;
  }

  async assign(staff: Principal, id: string, assigneeId: string | undefined, client: ClientInfo) {
    const target = assigneeId ?? staff.userId;
    const perms = await this.permissions.permissionsOf(target);
    if (!perms.has('disputes:manage')) {
      throw new AppError('VALIDATION_FAILED', 'Assignee cannot manage disputes', {}, [
        { field: 'assigneeId', code: 'NOT_ELIGIBLE' },
      ]);
    }
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      this.assertOpen(d);
      const to: DisputeStatus = d.status === 'OPEN' ? 'ASSIGNED' : d.status;
      await tx.dispute.update({
        where: { id },
        data: { assigneeId: target, status: to, version: { increment: 1 } },
      });
      await this.event(tx, d, 'ASSIGNED', d.status, to, 'STAFF', staff.userId, { assigneeId: target });
      await this.staffAudit(tx, staff, d, 'dispute.assigned', client, { assigneeId: target });
      return this.adminGet(id, tx);
    });
  }

  async addNote(
    staff: Principal,
    id: string,
    input: { body: string; visibility: NoteVisibility; requestInfo?: boolean },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      if (input.requestInfo && input.visibility !== 'PARTICIPANTS') {
        throw new AppError('VALIDATION_FAILED', 'An information request must be visible to the parties');
      }
      if (input.requestInfo) this.assertOpen(d);
      await tx.disputeNote.create({
        data: {
          disputeId: id,
          authorId: staff.userId,
          visibility: input.visibility,
          body: input.body.slice(0, 5000),
        },
      });
      if (input.requestInfo && d.status !== 'AWAITING_INFO') {
        await tx.dispute.update({
          where: { id },
          data: { status: 'AWAITING_INFO', version: { increment: 1 } },
        });
        await this.event(tx, d, 'INFO_REQUESTED', d.status, 'AWAITING_INFO', 'STAFF', staff.userId);
      }
      if (input.visibility === 'PARTICIPANTS') {
        await this.outbox.add(tx, {
          aggregateType: 'dispute',
          aggregateId: id,
          eventType: 'dispute.updated',
          payload: { change: input.requestInfo ? 'INFO_REQUESTED' : 'NOTE' },
        });
      }
      await this.staffAudit(tx, staff, d, 'dispute.note_added', client, {
        visibility: input.visibility,
        requestInfo: input.requestInfo ?? false,
      });
      return this.adminGet(id, tx);
    });
  }

  async escalate(staff: Principal, id: string, reason: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      this.assertOpen(d);
      await this.doEscalate(tx, d, 'STAFF', staff.userId, reason);
      await this.staffAudit(tx, staff, d, 'dispute.escalated', client, { reason });
      return this.adminGet(id, tx);
    });
  }

  async blockPayout(staff: Principal, id: string, blocked: boolean, reason: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      if (!d.groupId && !d.roundId) {
        throw new AppError('DISPUTE_ACTION_INVALID', 'The dispute is not about a group or round');
      }
      if (blocked) this.assertOpen(d);
      await tx.dispute.update({ where: { id }, data: { blocksPayout: blocked, version: { increment: 1 } } });
      await this.event(
        tx,
        d,
        blocked ? 'PAYOUT_BLOCKED' : 'PAYOUT_UNBLOCKED',
        null,
        null,
        'STAFF',
        staff.userId,
        {
          reason,
        },
      );
      await this.staffAudit(
        tx,
        staff,
        d,
        blocked ? 'dispute.payout_blocked' : 'dispute.payout_unblocked',
        client,
        {
          reason,
        },
      );
      return this.adminGet(id, tx);
    });
  }

  async resolve(staff: Principal, id: string, input: ResolveInput, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const d = await this.lock(tx, id);
      this.assertOpen(d);
      let refundId: string | null = null;
      if (input.refund) {
        if (input.outcome !== 'RESOLVED')
          throw new AppError('DISPUTE_ACTION_INVALID', 'Only an upheld dispute refunds');
        const paymentId =
          input.refund.paymentId ?? d.paymentTransactionId ?? (await this.contributionPayment(tx, d));
        if (!paymentId) throw new AppError('DISPUTE_ACTION_INVALID', 'No collected payment to refund');
        const refund = await this.refunds.createInTx(tx, {
          paymentId,
          amount: Money.parse(input.refund.amount, 'ETB', 'refund.amount'),
          reasonCode: input.refund.reasonCode,
          requestedById: staff.userId,
          contributionId: d.contributionId,
          disputeId: d.id,
        });
        refundId = refund.id;
      }
      if (input.payoutAction) {
        if (!d.payoutId) throw new AppError('DISPUTE_ACTION_INVALID', 'The dispute is not about a payout');
        await this.payouts.resolveTrackingDispute(tx, d.payoutId, input.payoutAction, staff.userId);
      }
      const now = this.clock.now();
      await tx.dispute.update({
        where: { id },
        data: {
          status: input.outcome,
          resolutionCode: input.resolutionCode,
          resolutionSummary: input.summary.slice(0, 5000),
          resolvedAt: now,
          blocksPayout: false,
          version: { increment: 1 },
        },
      });
      // The outcome the parties see; internal reasoning belongs in INTERNAL notes.
      await tx.disputeNote.create({
        data: {
          disputeId: id,
          authorId: staff.userId,
          visibility: 'PARTICIPANTS',
          body: input.summary.slice(0, 5000),
        },
      });
      await this.event(tx, d, 'RESOLVED', d.status, input.outcome, 'STAFF', staff.userId, {
        resolutionCode: input.resolutionCode,
        refundId,
        payoutAction: input.payoutAction ?? null,
      });
      await tx.riskEvent.updateMany({
        where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] }, details: { path: ['disputeId'], equals: id } },
        data: {
          status: 'ACTIONED',
          reviewedById: staff.userId,
          reviewedAt: now,
          actionTaken: `Dispute ${input.outcome.toLowerCase()} (${input.resolutionCode})`.slice(0, 500),
        },
      });
      await this.outbox.add(tx, {
        aggregateType: 'dispute',
        aggregateId: id,
        eventType: 'dispute.resolved',
        payload: { outcome: input.outcome, refundId },
      });
      await this.staffAudit(tx, staff, d, 'dispute.resolved', client, {
        outcome: input.outcome,
        resolutionCode: input.resolutionCode,
        refundId,
        payoutAction: input.payoutAction ?? null,
      });
      return this.adminGet(id, tx);
    });
  }

  /** ops tick: open disputes past their SLA are escalated once per breach and alert on-call. */
  async escalateOverdue(): Promise<{ escalated: number }> {
    const now = this.clock.now();
    const due = await this.prisma.dispute.findMany({
      where: { status: { in: OPEN_STATUSES }, slaDueAt: { lt: now } },
      select: { id: true },
      take: 200,
    });
    let escalated = 0;
    for (const { id } of due) {
      const done = await this.prisma.inTransaction(async (tx) => {
        const d = await this.lock(tx, id);
        if (!OPEN_STATUSES.includes(d.status) || d.slaDueAt >= now) return null;
        await this.doEscalate(tx, d, 'SYSTEM', null, 'SLA_BREACHED');
        return d;
      });
      if (!done) continue;
      escalated++;
      await this.alerts.raise({
        kind: 'DISPUTE_SLA_BREACH',
        severity: done.priority === 'URGENT' || done.priority === 'HIGH' ? 'HIGH' : 'MEDIUM',
        source: 'disputes',
        message: `Dispute ${done.referenceCode} passed its SLA and was escalated`,
        details: { disputeId: done.id, level: done.escalationLevel + 1 },
        dedupeKey: `dispute-sla:${done.id}:${done.escalationLevel + 1}`,
      });
    }
    return { escalated };
  }

  // ================================================================ internals

  /** Which object the dispute is about, whether the caller is a party, and who the other party is. */
  private async resolveTarget(tx: Tx, userId: string, input: OpenDisputeInput): Promise<Target> {
    const t: Target = {
      groupId: null,
      roundId: null,
      contributionId: null,
      paymentTransactionId: null,
      payoutId: null,
      respondentId: null,
    };
    const organizerOf = async (groupId: string) =>
      (await tx.ekubGroup.findUnique({ where: { id: groupId }, select: { organizerId: true } }))
        ?.organizerId ?? null;
    const other = (a: string | null) => (a && a !== userId ? a : null);

    if (input.payoutId) {
      const p = await tx.payout.findUnique({
        where: { id: input.payoutId },
        include: { payoutRequest: { include: { recipient: { select: { userId: true } } } } },
      });
      if (!p) throw new AppError('DISPUTE_NOT_PARTY');
      const organizer = await organizerOf(p.payoutRequest.groupId);
      const recipient = p.payoutRequest.recipient.userId;
      if (userId !== recipient && userId !== organizer) throw new AppError('DISPUTE_NOT_PARTY');
      Object.assign(t, {
        payoutId: p.id,
        groupId: p.payoutRequest.groupId,
        roundId: p.payoutRequest.roundId,
        respondentId: other(userId === recipient ? organizer : recipient),
      });
      return t;
    }
    if (input.contributionId) {
      const c = await tx.contribution.findUnique({
        where: { id: input.contributionId },
        include: { obligation: { select: { groupId: true, roundId: true } } },
      });
      if (!c) throw new AppError('DISPUTE_NOT_PARTY');
      const organizer = await organizerOf(c.obligation.groupId);
      if (userId !== c.payerUserId && userId !== organizer) throw new AppError('DISPUTE_NOT_PARTY');
      Object.assign(t, {
        contributionId: c.id,
        paymentTransactionId: c.paymentTransactionId,
        groupId: c.obligation.groupId,
        roundId: c.obligation.roundId,
        respondentId: other(userId === c.payerUserId ? organizer : c.payerUserId),
      });
      return t;
    }
    if (input.paymentId) {
      const p = await tx.paymentTransaction.findUnique({
        where: { id: input.paymentId },
        include: { obligation: { select: { groupId: true, roundId: true } } },
      });
      if (!p || p.payerUserId !== userId) throw new AppError('DISPUTE_NOT_PARTY');
      Object.assign(t, {
        paymentTransactionId: p.id,
        groupId: p.obligation?.groupId ?? null,
        roundId: p.obligation?.roundId ?? null,
      });
      return t;
    }
    const groupId =
      input.groupId ??
      (input.roundId
        ? (await tx.round.findUnique({ where: { id: input.roundId }, select: { groupId: true } }))?.groupId
        : undefined);
    if (input.roundId && !groupId) throw new AppError('DISPUTE_NOT_PARTY');
    if (groupId) {
      const member = await tx.membership.findFirst({ where: { groupId, userId }, select: { id: true } });
      if (!member) throw new AppError('DISPUTE_NOT_PARTY');
      if (input.roundId && input.groupId) {
        const r = await tx.round.findUnique({ where: { id: input.roundId }, select: { groupId: true } });
        if (r?.groupId !== input.groupId) throw new AppError('DISPUTE_NOT_PARTY');
      }
      Object.assign(t, {
        groupId,
        roundId: input.roundId ?? null,
        respondentId: other(await organizerOf(groupId)),
      });
      return t;
    }
    if (!['ACCOUNT_ACCESS', 'OTHER', 'UNAUTHORISED_TRANSACTION'].includes(input.category)) {
      throw new AppError('VALIDATION_FAILED', 'This category needs the item it is about', {}, [
        { field: 'category', code: 'TARGET_REQUIRED' },
      ]);
    }
    return t;
  }

  private async assertNoDuplicate(tx: Tx, userId: string, t: Target): Promise<void> {
    const key = t.payoutId ?? t.contributionId ?? t.paymentTransactionId ?? t.roundId ?? t.groupId;
    if (!key) return;
    const field: keyof Prisma.DisputeWhereInput = t.payoutId
      ? 'payoutId'
      : t.contributionId
        ? 'contributionId'
        : t.paymentTransactionId
          ? 'paymentTransactionId'
          : t.roundId
            ? 'roundId'
            : 'groupId';
    const dup = await tx.dispute.findFirst({
      where: { raisedById: userId, status: { in: OPEN_STATUSES }, [field]: key },
      select: { id: true },
    });
    if (dup) throw new AppError('DUPLICATE_OPEN_DISPUTE', undefined, { disputeId: dup.id });
  }

  private async contributionPayment(tx: Tx, d: Dispute): Promise<string | null> {
    if (!d.contributionId) return null;
    const c = await tx.contribution.findUnique({
      where: { id: d.contributionId },
      select: { paymentTransactionId: true },
    });
    return c?.paymentTransactionId ?? null;
  }

  private async doEscalate(
    tx: Tx,
    d: Dispute,
    actorType: 'STAFF' | 'SYSTEM',
    actorId: string | null,
    reason: string,
  ): Promise<void> {
    await tx.dispute.update({
      where: { id: d.id },
      data: {
        status: 'ESCALATED',
        escalationLevel: { increment: 1 },
        priority: BUMP[d.priority],
        slaDueAt: addHours(this.clock.now(), ESCALATED_SLA_HOURS),
        version: { increment: 1 },
      },
    });
    await this.event(tx, d, 'ESCALATED', d.status, 'ESCALATED', actorType, actorId, {
      reason,
      level: d.escalationLevel + 1,
    });
  }

  private async lock(tx: Tx, id: string): Promise<Dispute> {
    await tx.$queryRaw`SELECT id FROM disputes WHERE id = ${id}::uuid FOR UPDATE`;
    const d = await tx.dispute.findUnique({ where: { id } });
    if (!d) throw new AppError('NOT_FOUND');
    return d;
  }

  private async lockAsParty(tx: Tx, id: string, userId: string): Promise<Dispute> {
    const d = await this.lock(tx, id);
    if (d.raisedById !== userId && d.respondentId !== userId) throw new AppError('NOT_FOUND');
    return d;
  }

  private assertOpen(d: Dispute): void {
    if (!OPEN_STATUSES.includes(d.status)) throw new AppError('DISPUTE_STATE_INVALID');
  }

  private async touched(tx: Tx, d: Dispute, userId: string, change: string, client: ClientInfo) {
    await this.event(tx, d, change, null, null, 'CUSTOMER', userId);
    await this.outbox.add(tx, {
      aggregateType: 'dispute',
      aggregateId: d.id,
      eventType: 'dispute.updated',
      payload: { actorUserId: userId, change },
    });
    await this.audit.record(tx, {
      actorType: 'CUSTOMER',
      actorId: userId,
      action: `dispute.${change.toLowerCase()}`,
      resourceType: 'dispute',
      resourceId: d.id,
      groupId: d.groupId,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
  }

  private async event(
    tx: Tx,
    d: Dispute,
    type: string,
    fromStatus: DisputeStatus | null,
    toStatus: DisputeStatus | null,
    actorType: 'CUSTOMER' | 'STAFF' | 'SYSTEM',
    actorId: string | null,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await tx.disputeEvent.create({
      data: {
        disputeId: d.id,
        type,
        fromStatus,
        toStatus,
        actorType,
        actorId,
        metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  private async staffAudit(
    tx: Tx,
    staff: Principal,
    d: Dispute,
    action: string,
    client: ClientInfo,
    changes: Record<string, unknown>,
  ) {
    await this.audit.record(tx, {
      actorType: 'STAFF',
      actorId: staff.userId,
      action,
      resourceType: 'dispute',
      resourceId: d.id,
      groupId: d.groupId,
      outcome: 'SUCCESS',
      changes,
      ...clientAudit(client),
    });
  }

  private async customerView(db: Tx | PrismaService, id: string, viewerId: string) {
    const d = await db.dispute.findUniqueOrThrow({
      where: { id },
      include: {
        notes: { where: { visibility: 'PARTICIPANTS' }, orderBy: { createdAt: 'asc' } },
        evidence: { orderBy: { createdAt: 'asc' } },
      },
    });
    return {
      ...summary(d, viewerId),
      description: d.description,
      resolutionCode: d.resolutionCode,
      resolutionSummary: d.resolutionSummary,
      resolvedAt: d.resolvedAt,
      messages: d.notes.map((n) => noteView(n, viewerId)),
      evidence: d.evidence.map((e) => ({
        id: e.id,
        fileId: e.uploadedById === viewerId ? e.fileId : null,
        mine: e.uploadedById === viewerId,
        description: e.description,
        createdAt: e.createdAt,
      })),
    };
  }
}

function referenceCode(): string {
  let code = 'DSP-';
  for (let i = 0; i < 8; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

function summary(d: Dispute, viewerId: string) {
  return {
    id: d.id,
    referenceCode: d.referenceCode,
    category: d.category,
    status: d.status,
    role: d.raisedById === viewerId ? ('RAISER' as const) : ('RESPONDENT' as const),
    groupId: d.groupId,
    roundId: d.roundId,
    contributionId: d.contributionId,
    paymentId: d.paymentTransactionId,
    payoutId: d.payoutId,
    slaDueAt: d.slaDueAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function adminSummary(d: Dispute) {
  return {
    id: d.id,
    referenceCode: d.referenceCode,
    category: d.category,
    status: d.status,
    priority: d.priority,
    escalationLevel: d.escalationLevel,
    blocksPayout: d.blocksPayout,
    assigneeId: d.assigneeId,
    groupId: d.groupId,
    slaDueAt: d.slaDueAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function noteView(n: { id: string; authorId: string; body: string; createdAt: Date }, viewerId: string) {
  return { id: n.id, mine: n.authorId === viewerId, body: n.body, createdAt: n.createdAt };
}
