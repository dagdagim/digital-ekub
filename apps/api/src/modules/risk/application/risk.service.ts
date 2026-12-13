import { Injectable, OnModuleInit } from '@nestjs/common';
import type { Prisma, RiskEvent, RiskEventStatus, RiskSeverity } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { OPEN_STATUSES } from '../../disputes/application/disputes.service';
import { OpsJobs } from '../../operations/application/ops-jobs';
import { SystemSettings } from '../../administration/application/system-settings';

/** Open disputes from distinct members against one organizer that hold the group's payouts. */
export const ORGANIZER_DISPUTE_CLUSTER = 3;

const LIVE: RiskEventStatus[] = ['OPEN', 'ACKNOWLEDGED'];

/**
 * Risk events and holds (docs/10 §6, docs/14 §6). A blocking OPEN/ACKNOWLEDGED event is a hold:
 * payout eligibility refuses its group or subject user. Rules run on the `ops` queue; staff
 * review events, place manual holds and release them (ACTIONED/DISMISSED), always audited.
 */
@Injectable()
export class RiskService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly opsJobs: OpsJobs,
    private readonly audit: AuditService,
    private readonly settings: SystemSettings,
  ) {}

  onModuleInit(): void {
    this.opsJobs.register('risk-rules', { everyMs: 15 * 60_000, run: () => this.evaluateRules() });
  }

  /** Runs every rule; each creates at most one live event per subject. */
  async evaluateRules(): Promise<{ created: number }> {
    const now = this.clock.now();
    let created = 0;
    // Failed collections by one payer within an hour that suggest card/wallet testing (runtime config).
    const velocity = await this.settings.get('risk.payment_failure_velocity');

    const failures = await this.prisma.paymentTransaction.groupBy({
      by: ['payerUserId'],
      where: {
        direction: 'COLLECTION',
        status: { in: ['FAILED', 'EXPIRED'] },
        updatedAt: { gt: addHours(now, -1) },
        payerUserId: { not: null },
      },
      _count: { _all: true },
      having: { payerUserId: { _count: { gte: velocity } } },
    });
    for (const f of failures) {
      if (
        await this.raiseOnce(
          'PAYMENT_FAILURE_VELOCITY',
          { subjectUserId: f.payerUserId! },
          {
            severity: 'MEDIUM',
            isBlocking: false,
            details: { failedLastHour: f._count._all },
          },
        )
      )
        created++;
    }

    const clusters = await this.prisma.dispute.groupBy({
      by: ['groupId', 'respondentId'],
      where: {
        status: { in: OPEN_STATUSES },
        groupId: { not: null },
        respondentId: { not: null },
        category: {
          in: ['ORGANIZER_MISCONDUCT', 'PAYOUT_NOT_RECEIVED', 'PAYMENT_NOT_RECORDED', 'INCORRECT_AMOUNT'],
        },
      },
      _count: { _all: true },
    });
    for (const c of clusters) {
      const group = await this.prisma.ekubGroup.findUnique({
        where: { id: c.groupId! },
        select: { organizerId: true },
      });
      if (!group || group.organizerId !== c.respondentId) continue;
      const raisers = await this.prisma.dispute.findMany({
        where: { groupId: c.groupId, respondentId: c.respondentId, status: { in: OPEN_STATUSES } },
        distinct: ['raisedById'],
        select: { raisedById: true },
      });
      if (raisers.length < ORGANIZER_DISPUTE_CLUSTER) continue;
      if (
        await this.raiseOnce(
          'ORGANIZER_DISPUTE_CLUSTER',
          { groupId: c.groupId!, subjectUserId: c.respondentId! },
          {
            severity: 'HIGH',
            isBlocking: true,
            details: { openDisputes: c._count._all, distinctRaisers: raisers.length },
          },
        )
      )
        created++;
    }
    return { created };
  }

  private async raiseOnce(
    type: string,
    subject: { subjectUserId?: string; groupId?: string },
    e: { severity: RiskSeverity; isBlocking: boolean; details: Record<string, unknown> },
  ): Promise<boolean> {
    const live = await this.prisma.riskEvent.findFirst({
      where: { type, status: { in: LIVE }, ...subject },
      select: { id: true },
    });
    if (live) return false;
    await this.prisma.riskEvent.create({
      data: {
        type,
        ...subject,
        severity: e.severity,
        isBlocking: e.isBlocking,
        details: e.details as Prisma.InputJsonValue,
      },
    });
    return true;
  }

  // ---------------------------------------------------------------- staff

  async list(q: {
    status?: RiskEventStatus;
    severity?: RiskSeverity;
    type?: string;
    blocking?: boolean;
    groupId?: string;
    subjectUserId?: string;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.riskEvent.findMany({
      where: {
        ...(q.status && { status: q.status }),
        ...(q.severity && { severity: q.severity }),
        ...(q.type && { type: q.type }),
        ...(q.blocking !== undefined && { isBlocking: q.blocking }),
        ...(q.groupId && { groupId: q.groupId }),
        ...(q.subjectUserId && { subjectUserId: q.subjectUserId }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(rows, q.limit, view, (r) => ({ id: r.id }));
  }

  async get(id: string) {
    const r = await this.prisma.riskEvent.findUnique({ where: { id } });
    if (!r) throw new AppError('NOT_FOUND');
    return view(r);
  }

  /** A manual hold: a blocking event on a user or a group until staff release it. */
  async placeHold(
    staff: Principal,
    input: { subjectUserId?: string; groupId?: string; severity: RiskSeverity; reason: string },
    client: ClientInfo,
  ) {
    if (!input.subjectUserId && !input.groupId) {
      throw new AppError('VALIDATION_FAILED', 'A hold needs a user or a group', {}, [
        { field: 'subjectUserId', code: 'REQUIRED' },
      ]);
    }
    return this.prisma.inTransaction(async (tx) => {
      if (input.subjectUserId && !(await tx.user.findUnique({ where: { id: input.subjectUserId } }))) {
        throw new AppError('NOT_FOUND');
      }
      if (input.groupId && !(await tx.ekubGroup.findUnique({ where: { id: input.groupId } }))) {
        throw new AppError('NOT_FOUND');
      }
      const r = await tx.riskEvent.create({
        data: {
          type: 'MANUAL_HOLD',
          severity: input.severity,
          isBlocking: true,
          subjectUserId: input.subjectUserId ?? null,
          groupId: input.groupId ?? null,
          details: { reason: input.reason.slice(0, 1000), placedById: staff.userId },
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'risk.hold_placed',
        resourceType: 'risk_event',
        resourceId: r.id,
        groupId: r.groupId,
        outcome: 'SUCCESS',
        reason: input.reason,
        ...clientAudit(client),
      });
      return view(r);
    });
  }

  /** Review: ACKNOWLEDGED keeps a hold in force; ACTIONED or DISMISSED releases it. */
  async review(
    staff: Principal,
    id: string,
    input: { status: 'ACKNOWLEDGED' | 'ACTIONED' | 'DISMISSED'; note: string },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM risk_events WHERE id = ${id}::uuid FOR UPDATE`;
      const r = await tx.riskEvent.findUnique({ where: { id } });
      if (!r) throw new AppError('NOT_FOUND');
      if (!LIVE.includes(r.status) || r.status === input.status)
        throw new AppError('RISK_EVENT_STATE_INVALID');
      const updated = await tx.riskEvent.update({
        where: { id },
        data: {
          status: input.status,
          reviewedById: staff.userId,
          reviewedAt: this.clock.now(),
          actionTaken: input.note.slice(0, 500),
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'risk.event_reviewed',
        resourceType: 'risk_event',
        resourceId: id,
        groupId: r.groupId,
        outcome: 'SUCCESS',
        reason: input.note,
        changes: {
          from: r.status,
          to: input.status,
          holdReleased: r.isBlocking && input.status !== 'ACKNOWLEDGED',
        },
        ...clientAudit(client),
      });
      return view(updated);
    });
  }
}

function view(r: RiskEvent) {
  return {
    id: r.id,
    type: r.type,
    severity: r.severity,
    status: r.status,
    isBlocking: r.isBlocking,
    holdActive: r.isBlocking && LIVE.includes(r.status),
    subjectUserId: r.subjectUserId,
    groupId: r.groupId,
    score: r.score,
    details: r.details,
    reviewedById: r.reviewedById,
    reviewedAt: r.reviewedAt,
    actionTaken: r.actionTaken,
    createdAt: r.createdAt,
  };
}
