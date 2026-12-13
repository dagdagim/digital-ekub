import { Injectable } from '@nestjs/common';
import type { ActorType, AuditLog, Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService } from '../../../common/persistence/prisma.service';

export interface AuditQuery {
  actorId?: string;
  actorType?: ActorType;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  groupId?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  limit: number;
}

/** Audit log search for `audit:read` (docs/05 §15). Exports go through the AUDIT_LOG report. */
@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  where(q: Omit<AuditQuery, 'cursor' | 'limit'>): Prisma.AuditLogWhereInput {
    return {
      ...(q.actorId && { actorId: q.actorId }),
      ...(q.actorType && { actorType: q.actorType }),
      // A trailing dot searches a family: "payout." matches every payout action.
      ...(q.action && (q.action.endsWith('.') ? { action: { startsWith: q.action } } : { action: q.action })),
      ...(q.resourceType && { resourceType: q.resourceType }),
      ...(q.resourceId && { resourceId: q.resourceId }),
      ...(q.groupId && { groupId: q.groupId }),
      ...((q.from || q.to) && { occurredAt: { ...(q.from && { gte: q.from }), ...(q.to && { lt: q.to }) } }),
    };
  }

  async list(q: AuditQuery) {
    // Audit ids are a bigint sequence: the cursor is the last id seen.
    let before: bigint | null = null;
    if (q.cursor) {
      if (!/^\d{1,19}$/.test(q.cursor)) {
        throw new AppError('VALIDATION_FAILED', 'Invalid cursor', {}, [{ field: 'cursor', code: 'INVALID' }]);
      }
      before = BigInt(q.cursor);
    }
    const rows = await this.prisma.auditLog.findMany({
      where: { ...this.where(q), ...(before !== null && { id: { lt: before } }) },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    const more = rows.length > q.limit;
    const slice = more ? rows.slice(0, q.limit) : rows;
    return {
      data: slice.map(view),
      page: { nextCursor: more ? slice[slice.length - 1]!.id.toString() : null, limit: q.limit },
    };
  }
}

export function view(a: AuditLog) {
  return {
    id: a.id.toString(),
    occurredAt: a.occurredAt,
    actorType: a.actorType,
    actorId: a.actorId,
    actorRoles: a.actorRoles,
    action: a.action,
    resourceType: a.resourceType,
    resourceId: a.resourceId,
    groupId: a.groupId,
    outcome: a.outcome,
    reason: a.reason,
    changes: a.changes,
    requestId: a.requestId,
    hash: a.hash,
  };
}
