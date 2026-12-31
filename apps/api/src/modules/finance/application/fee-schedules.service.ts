import { Injectable, OnModuleInit } from '@nestjs/common';
import type {
  ApprovalRequest,
  FeeBearer,
  FeeCalculation,
  FeeKind,
  FeeSchedule,
  Prisma,
} from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { ApprovalsService } from './approvals.service';

export interface NewFeeSchedule {
  code: string;
  kind: FeeKind;
  calculation: FeeCalculation;
  fixedAmount?: string;
  basisPoints?: number;
  minAmount?: string;
  maxAmount?: string;
  bearer: FeeBearer;
  /** Commission only: the plan this rate is for (empty: the general rate). */
  planCode?: string;
  disclosureText: { am: string; en: string };
  effectiveFrom: Date;
}

/**
 * Fee schedules (docs/08 §4, docs/17 D-08): versioned drafts; activation needs a legal approval
 * reference and a FEE_SCHEDULE_ACTIVATION approval. No code path assesses fees in this phase, so an
 * ACTIVE schedule charges nothing until fee assessment is switched on in a later release.
 */
@Injectable()
export class FeeSchedulesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly approvals: ApprovalsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('FEE_SCHEDULE_ACTIVATION', {
      execute: (tx, a) => this.activate(tx, a),
      rejected: (tx, a) => this.backToDraft(tx, a),
    });
  }

  async list() {
    const rows = await this.prisma.feeSchedule.findMany({
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
      take: 500,
    });
    return { feeAssessmentEnabled: false, data: rows.map((r) => this.view(r)) };
  }

  async create(staff: Principal, input: NewFeeSchedule, client: ClientInfo) {
    const fixed = input.fixedAmount ? Money.parse(input.fixedAmount, 'ETB', 'fixedAmount') : null;
    const needsFixed = input.calculation !== 'BASIS_POINTS';
    const needsBps = input.calculation !== 'FIXED';
    if ((needsFixed && !fixed) || (needsBps && input.basisPoints === undefined)) {
      throw new AppError(
        'VALIDATION_FAILED',
        `${input.calculation} needs ${needsFixed ? 'fixedAmount' : ''}${needsFixed && needsBps ? ' and ' : ''}${needsBps ? 'basisPoints' : ''}`,
      );
    }
    // A fee on someone's money stays at 20% or less; only the platform's share of a late fee (money
    // already charged to the late payer) may go higher.
    const cap = input.kind === 'LATE_FEE_SHARE' ? 10_000 : 2_000;
    if (needsBps && input.basisPoints! > cap) {
      throw new AppError('VALIDATION_FAILED', undefined, undefined, [
        { field: 'basisPoints', code: 'MAX', message: `At most ${cap / 100}%` },
      ]);
    }
    if (input.kind === 'FEATURED_LISTING' && input.calculation !== 'FIXED') {
      throw new AppError(
        'VALIDATION_FAILED',
        'A featured listing is priced per day as a fixed amount',
        undefined,
        [{ field: 'calculation', code: 'ISIN', message: 'Use FIXED' }],
      );
    }
    const planCode = input.planCode?.trim() || null;
    if (planCode) {
      if (input.kind !== 'PAYOUT_SERVICE_FEE') {
        throw new AppError('VALIDATION_FAILED', undefined, undefined, [
          {
            field: 'planCode',
            code: 'NOT_ALLOWED',
            message: 'Plan: only the commission (PAYOUT_SERVICE_FEE) can differ by plan. Leave it empty.',
          },
        ]);
      }
      if (
        !(await this.prisma.subscriptionPlan.findFirst({ where: { code: planCode }, select: { id: true } }))
      ) {
        throw new AppError('VALIDATION_FAILED', undefined, undefined, [
          { field: 'planCode', code: 'UNKNOWN', message: `Plan: there is no plan with the code ${planCode}` },
        ]);
      }
    }
    const min = input.minAmount ? Money.parse(input.minAmount, 'ETB', 'minAmount') : null;
    const max = input.maxAmount ? Money.parse(input.maxAmount, 'ETB', 'maxAmount') : null;
    if (min && max && min.santim > max.santim)
      throw new AppError('VALIDATION_FAILED', 'minAmount exceeds maxAmount');
    const row = await this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fee-schedule:${input.code}`}))`;
      const last = await tx.feeSchedule.findFirst({
        where: { code: input.code },
        orderBy: { version: 'desc' },
      });
      const created = await tx.feeSchedule.create({
        data: {
          code: input.code,
          version: (last?.version ?? 0) + 1,
          kind: input.kind,
          calculation: input.calculation,
          fixedAmount: needsFixed ? fixed!.santim : null,
          basisPoints: needsBps ? input.basisPoints! : null,
          minAmount: min?.santim ?? null,
          maxAmount: max?.santim ?? null,
          bearer: input.bearer,
          planCode,
          disclosureText: input.disclosureText as Prisma.InputJsonValue,
          effectiveFrom: input.effectiveFrom,
          createdById: staff.userId,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'fee_schedule.drafted',
        resourceType: 'fee_schedule',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: { code: created.code, version: created.version, planCode: created.planCode },
        ...clientAudit(client),
      });
      return created;
    });
    return this.view(row);
  }

  /** Submits a draft for activation; the legal reference is mandatory (DB CHECK on ACTIVE). */
  async submit(
    staff: Principal,
    id: string,
    input: { legalApprovalRef: string; reason: string },
    client: ClientInfo,
  ) {
    const approvalId = await this.prisma.inTransaction(async (tx) => {
      const fs = await this.lock(tx, id);
      if (fs.status !== 'DRAFT') throw new AppError('FEE_SCHEDULE_STATE_INVALID');
      await tx.feeSchedule.update({
        where: { id },
        data: { status: 'PENDING_APPROVAL', legalApprovalRef: input.legalApprovalRef },
      });
      const approval = await this.approvals.create(tx, {
        type: 'FEE_SCHEDULE_ACTIVATION',
        targetType: 'fee_schedule',
        targetId: id,
        payload: {
          feeScheduleId: id,
          code: fs.code,
          version: fs.version,
          legalApprovalRef: input.legalApprovalRef,
        },
        reason: input.reason,
        requestedById: staff.userId,
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'fee_schedule.submitted',
        resourceType: 'fee_schedule',
        resourceId: id,
        outcome: 'SUCCESS',
        changes: { approvalId: approval.id, legalApprovalRef: input.legalApprovalRef },
        ...clientAudit(client),
      });
      return approval.id;
    });
    return {
      feeSchedule: this.view(await this.prisma.feeSchedule.findUniqueOrThrow({ where: { id } })),
      approvalId,
    };
  }

  private async activate(tx: Tx, approval: ApprovalRequest) {
    const { feeScheduleId } = approval.payload as { feeScheduleId: string };
    const fs = await this.lock(tx, feeScheduleId);
    if (fs.status !== 'PENDING_APPROVAL' || !fs.legalApprovalRef)
      throw new AppError('FEE_SCHEDULE_STATE_INVALID');
    const now = this.clock.now();
    // A new version retires the old; a plan's commission also retires that plan's earlier one.
    await tx.feeSchedule.updateMany({
      where: {
        status: 'ACTIVE',
        id: { not: fs.id },
        OR: [{ code: fs.code }, ...(fs.planCode ? [{ kind: fs.kind, planCode: fs.planCode }] : [])],
      },
      data: { status: 'RETIRED', effectiveTo: now },
    });
    await tx.feeSchedule.update({ where: { id: fs.id }, data: { status: 'ACTIVE' } });
    return { feeScheduleId: fs.id, status: 'ACTIVE' };
  }

  private async backToDraft(tx: Tx, approval: ApprovalRequest): Promise<void> {
    const { feeScheduleId } = approval.payload as { feeScheduleId: string };
    await tx.feeSchedule.updateMany({
      where: { id: feeScheduleId, status: 'PENDING_APPROVAL' },
      data: { status: 'DRAFT', legalApprovalRef: null },
    });
  }

  private async lock(tx: Tx, id: string): Promise<FeeSchedule> {
    await tx.$queryRaw`SELECT id FROM fee_schedules WHERE id = ${id}::uuid FOR UPDATE`;
    const fs = await tx.feeSchedule.findUnique({ where: { id } });
    if (!fs) throw new AppError('NOT_FOUND');
    return fs;
  }

  private view(r: FeeSchedule) {
    const money = (v: bigint | null) => (v === null ? null : Money.ofSantim(v).toJSON());
    return {
      id: r.id,
      code: r.code,
      version: r.version,
      kind: r.kind,
      calculation: r.calculation,
      fixedAmount: money(r.fixedAmount),
      basisPoints: r.basisPoints,
      minAmount: money(r.minAmount),
      maxAmount: money(r.maxAmount),
      bearer: r.bearer,
      planCode: r.planCode,
      status: r.status,
      legalApprovalRef: r.legalApprovalRef,
      disclosureText: r.disclosureText,
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo,
      createdById: r.createdById,
      createdAt: r.createdAt,
    };
  }
}
