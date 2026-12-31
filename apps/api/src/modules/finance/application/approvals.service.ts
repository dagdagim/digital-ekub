import { Injectable } from '@nestjs/common';
import type {
  ApprovalDecision,
  ApprovalRequest,
  ApprovalRequestStatus,
  ApprovalRequestType,
  Prisma,
} from '@prisma/client';
import { sha256Hex } from '../../../common/security/crypto';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { PermissionService } from '../../access-control/application/permission.service';
import { ROLES } from '../../access-control/domain/catalog';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';

/** Besides `approvals:decide`, the approver needs the permission that owns the request type. */
export const TYPE_PERMISSION: Record<ApprovalRequestType, string> = {
  LEDGER_ADJUSTMENT: 'ledger:approve_adjustment',
  FEE_SCHEDULE_ACTIVATION: 'fees:activate',
  REFUND: 'refunds:approve',
  SYSTEM_CONFIG_CHANGE: 'config:approve_change',
  ROLE_GRANT: 'roles:approve',
  OBLIGATION_WAIVER: 'ledger:approve_adjustment',
  GROUP_TERMINATION: 'ekub:terminate_approve',
  COMPANY_ACCOUNT_ACTIVATION: 'config:approve_change',
  COMPANY_PAYOUT: 'payouts:approve',
  GUARANTEE_COVER: 'payouts:approve',
};

export interface ApprovalHandler {
  /** Runs in the deciding transaction once enough approvals are in; returns a result summary. */
  execute(tx: Tx, approval: ApprovalRequest, approverId: string): Promise<Record<string, unknown> | void>;
  rejected?(tx: Tx, approval: ApprovalRequest, approverId: string): Promise<void>;
}

const DEFAULT_TTL_HOURS = 72;

/** Which part of the list: what waits on me, or what I asked for. Default: both. */
export type ApprovalScope = 'TO_DECIDE' | 'ASKED_BY_ME';

/** The staff roles that may decide a type, by name: "Finance approver or Super administrator". */
export function whoDecides(type: ApprovalRequestType): string {
  const names = ROLES.filter(
    (r) =>
      r.appliesTo === 'STAFF' &&
      r.permissions.includes('approvals:decide') &&
      (r.permissions as readonly string[]).includes(TYPE_PERMISSION[type]),
  ).map((r) => r.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : (names[0] ?? 'Nobody');
}

/** The types this person may decide: approvals:decide plus the type's own permission. */
function decidable(granted: ReadonlySet<string>): ApprovalRequestType[] {
  if (!granted.has('approvals:decide')) return [];
  return (Object.keys(TYPE_PERMISSION) as ApprovalRequestType[]).filter((t) =>
    granted.has(TYPE_PERMISSION[t]),
  );
}

/** Canonical JSON (sorted keys) so the payload hash does not depend on key order. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * Generic maker-checker approvals (docs/05 §12, docs/06 §4): the exact change is stored as a
 * hashed payload when requested and executed verbatim, in the deciding transaction, once approved.
 */
@Injectable()
export class ApprovalsService {
  private readonly handlers = new Map<ApprovalRequestType, ApprovalHandler>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly permissions: PermissionService,
    private readonly audit: AuditService,
  ) {}

  register(type: ApprovalRequestType, handler: ApprovalHandler): void {
    this.handlers.set(type, handler);
  }

  async create(
    tx: Tx,
    input: {
      type: ApprovalRequestType;
      targetType: string;
      targetId?: string | null;
      payload: Record<string, unknown>;
      reason: string;
      requestedById: string;
      requiredApprovals?: number;
      ttlHours?: number;
    },
  ): Promise<ApprovalRequest> {
    if (!this.handlers.has(input.type))
      throw new AppError('APPROVAL_PAYLOAD_INVALID', `No executor for ${input.type}`);
    return tx.approvalRequest.create({
      data: {
        type: input.type,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        payload: input.payload as Prisma.InputJsonValue,
        payloadHash: sha256Hex(canonicalJson(input.payload)),
        reason: input.reason,
        requestedById: input.requestedById,
        requiredApprovals: input.requiredApprovals ?? 1,
        expiresAt: addHours(this.clock.now(), input.ttlHours ?? DEFAULT_TTL_HOURS),
      },
    });
  }

  /**
   * Second approvals one staff member sees: those they may decide and those they asked for.
   * Staff who read the audit log see every request, with who may decide it.
   */
  async list(
    viewer: Principal,
    q: {
      status?: ApprovalRequestStatus;
      type?: ApprovalRequestType;
      scope?: ApprovalScope;
      limit: number;
      cursor?: string;
    },
  ) {
    const granted = await this.permissions.permissionsOf(viewer.userId);
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.approvalRequest.findMany({
      where: {
        AND: [
          this.visibleTo(viewer.userId, granted, q.scope),
          ...(q.status ? [{ status: q.status }] : []),
          ...(q.type ? [{ type: q.type }] : []),
          ...(cursor ? [{ id: { lt: cursor.id } }] : []),
        ],
      },
      include: { decisions: { orderBy: { createdAt: 'asc' } } },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.view(r, viewer.userId, granted),
      (r) => ({ id: r.id }),
    );
  }

  async get(id: string, viewer: Principal) {
    const granted = await this.permissions.permissionsOf(viewer.userId);
    const row = await this.prisma.approvalRequest.findFirst({
      where: { AND: [{ id }, this.visibleTo(viewer.userId, granted)] },
      include: { decisions: { orderBy: { createdAt: 'asc' } } },
    });
    if (!row) throw new AppError('NOT_FOUND');
    return this.view(row, viewer.userId, granted);
  }

  private visibleTo(
    userId: string,
    granted: ReadonlySet<string>,
    scope?: ApprovalScope,
  ): Prisma.ApprovalRequestWhereInput {
    const mine: Prisma.ApprovalRequestWhereInput = { requestedById: userId };
    if (scope === 'ASKED_BY_ME') return mine;
    const toDecide: Prisma.ApprovalRequestWhereInput = {
      type: { in: decidable(granted) },
      requestedById: { not: userId },
      decisions: { none: { approverId: userId } },
    };
    if (scope === 'TO_DECIDE') return toDecide;
    if (granted.has('audit:read')) return {};
    return { OR: [mine, { type: { in: decidable(granted) } }] };
  }

  async decide(
    staff: Principal,
    id: string,
    input: { decision: 'APPROVE' | 'REJECT'; note?: string },
    client: ClientInfo,
  ) {
    const found = await this.prisma.approvalRequest.findUnique({ where: { id } });
    if (!found) throw new AppError('NOT_FOUND');
    const granted = await this.permissions.permissionsOf(staff.userId);
    if (!granted.has(TYPE_PERMISSION[found.type])) throw new AppError('FORBIDDEN');

    await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM approval_requests WHERE id = ${id}::uuid FOR UPDATE`;
      const req = await tx.approvalRequest.findUniqueOrThrow({ where: { id } });
      if (req.status !== 'PENDING') throw new AppError('APPROVAL_STATE_INVALID');
      if (req.expiresAt <= this.clock.now())
        throw new AppError('APPROVAL_STATE_INVALID', 'Approval request expired');
      if (sha256Hex(canonicalJson(req.payload)) !== req.payloadHash) {
        throw new AppError('APPROVAL_PAYLOAD_INVALID', 'Stored payload does not match its hash');
      }
      const dup = await tx.approvalDecision.count({
        where: { approvalRequestId: id, approverId: staff.userId },
      });
      if (req.requestedById === staff.userId || dup > 0) throw new AppError('MAKER_CHECKER_VIOLATION');
      try {
        await tx.approvalDecision.create({
          data: {
            approvalRequestId: id,
            approverId: staff.userId,
            decision: input.decision,
            note: input.note ?? null,
            stepUpVerified: true,
          },
        });
      } catch (err) {
        if (err instanceof Error && /Maker-checker|Unique constraint/i.test(err.message)) {
          throw new AppError('MAKER_CHECKER_VIOLATION');
        }
        throw err;
      }
      const handler = this.handlers.get(req.type);
      if (!handler) throw new AppError('APPROVAL_PAYLOAD_INVALID', `No executor for ${req.type}`);

      let action = 'approval.approval_recorded';
      let result: Record<string, unknown> | void = undefined;
      if (input.decision === 'REJECT') {
        await tx.approvalRequest.update({ where: { id }, data: { status: 'REJECTED' } });
        await handler.rejected?.(tx, req, staff.userId);
        action = 'approval.rejected';
      } else {
        const approvals = await tx.approvalDecision.count({
          where: { approvalRequestId: id, decision: 'APPROVE' },
        });
        if (approvals >= req.requiredApprovals) {
          result = await handler.execute(tx, req, staff.userId);
          await tx.approvalRequest.update({
            where: { id },
            data: { status: 'EXECUTED', executedAt: this.clock.now() },
          });
          action = 'approval.executed';
        }
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action,
        resourceType: 'approval_request',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: input.note,
        changes: {
          type: req.type,
          targetType: req.targetType,
          targetId: req.targetId,
          ...(result ? { result } : {}),
        },
        ...clientAudit(client),
      });
    });
    return this.get(id, staff);
  }

  /** Lapsed requests expire; their handlers' rejection hooks undo any "pending" marks. */
  async expireStale(): Promise<number> {
    const stale = await this.prisma.approvalRequest.findMany({
      where: { status: 'PENDING', expiresAt: { lte: this.clock.now() } },
      take: 200,
    });
    for (const s of stale) {
      await this.prisma.inTransaction(async (tx) => {
        const res = await tx.approvalRequest.updateMany({
          where: { id: s.id, status: 'PENDING' },
          data: { status: 'EXPIRED' },
        });
        if (res.count === 1) await this.handlers.get(s.type)?.rejected?.(tx, s, 'SYSTEM');
      });
    }
    return stale.length;
  }

  view(
    r: ApprovalRequest & { decisions: ApprovalDecision[] },
    viewerId: string,
    granted: ReadonlySet<string>,
  ) {
    return {
      id: r.id,
      type: r.type,
      status: r.status,
      targetType: r.targetType,
      targetId: r.targetId,
      payload: r.payload,
      reason: r.reason,
      requestedById: r.requestedById,
      requiredApprovals: r.requiredApprovals,
      expiresAt: r.expiresAt,
      executedAt: r.executedAt,
      createdAt: r.createdAt,
      decisions: r.decisions.map((d) => ({
        approverId: d.approverId,
        decision: d.decision,
        note: d.note,
        createdAt: d.createdAt,
      })),
      whoDecides: whoDecides(r.type),
      youCanDecide:
        r.status === 'PENDING' &&
        r.requestedById !== viewerId &&
        decidable(granted).includes(r.type) &&
        !r.decisions.some((d) => d.approverId === viewerId),
    };
  }
}
