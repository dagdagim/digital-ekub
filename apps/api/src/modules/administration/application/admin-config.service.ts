import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { ApprovalsService } from '../../finance/application/approvals.service';
import { CONFIG_KEYS, configDef } from '../domain/config-registry';

interface ChangePayload {
  key: string;
  value: unknown;
  expectedVersion: number;
}

/**
 * Admin configuration API (docs/05 §15): reads every registered key; changes to non-sensitive
 * keys apply at once, sensitive ones become a SYSTEM_CONFIG_CHANGE approval executed verbatim by
 * a second person (`config:approve_change`). Every change is audited with before and after.
 */
@Injectable()
export class AdminConfigService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly approvals: ApprovalsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('SYSTEM_CONFIG_CHANGE', {
      execute: async (tx, approval, approverId) => this.executeApproved(tx, approval, approverId),
    });
  }

  async list() {
    const rows = await this.prisma.systemConfig.findMany({
      where: { key: { in: Object.keys(CONFIG_KEYS) } },
    });
    return {
      data: Object.entries(CONFIG_KEYS).map(([key, def]) => {
        const row = rows.find((r) => r.key === key);
        return {
          key,
          description: def.description,
          sensitive: def.sensitive,
          value: row?.value ?? def.defaultValue,
          isDefault: !row,
          version: row?.version ?? 0,
          updatedById: row?.updatedById ?? null,
          updatedAt: row?.updatedAt ?? null,
        };
      }),
    };
  }

  async change(
    staff: Principal,
    key: string,
    input: { value: unknown; reason: string; expectedVersion?: number },
    client: ClientInfo,
  ) {
    const def = configDef(key);
    if (!def) throw new AppError('CONFIG_KEY_UNKNOWN');
    const parsed = def.schema.safeParse(input.value);
    if (!parsed.success) {
      throw new AppError(
        'CONFIG_VALUE_INVALID',
        undefined,
        {},
        parsed.error.issues.map((i) => ({
          field: ['value', ...i.path].join('.'),
          code: i.code,
          message: i.message,
        })),
      );
    }
    return this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`config:${key}`}))`;
      const row = await tx.systemConfig.findUnique({ where: { key } });
      const version = row?.version ?? 0;
      if (input.expectedVersion !== undefined && input.expectedVersion !== version) {
        throw new AppError('CONFIG_VERSION_CONFLICT', undefined, { currentVersion: version });
      }
      if (def.sensitive && !def.immediate?.(parsed.data)) {
        const pending = await tx.approvalRequest.findFirst({
          where: {
            type: 'SYSTEM_CONFIG_CHANGE',
            status: 'PENDING',
            targetType: 'system_config',
            targetId: key,
          },
          select: { id: true },
        });
        if (pending)
          throw new AppError('CONFIG_CHANGE_PENDING', undefined, { approvalRequestId: pending.id });
        const approval = await this.approvals.create(tx, {
          type: 'SYSTEM_CONFIG_CHANGE',
          targetType: 'system_config',
          targetId: key,
          payload: { key, value: parsed.data, expectedVersion: version } as unknown as Record<
            string,
            unknown
          >,
          reason: input.reason,
          requestedById: staff.userId,
        });
        await this.audit.record(tx, {
          actorType: 'STAFF',
          actorId: staff.userId,
          action: 'config.change_requested',
          resourceType: 'system_config',
          resourceId: key,
          outcome: 'SUCCESS',
          reason: input.reason,
          changes: { approvalRequestId: approval.id },
          ...clientAudit(client),
        });
        return { key, status: 'PENDING_APPROVAL' as const, approvalRequestId: approval.id, version };
      }
      const next = await this.apply(tx, key, parsed.data, staff.userId, version);
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'config.changed',
        resourceType: 'system_config',
        resourceId: key,
        outcome: 'SUCCESS',
        reason: input.reason,
        changes: { before: row?.value ?? null, after: parsed.data as Prisma.InputJsonValue },
        ...clientAudit(client),
      });
      return { key, status: 'APPLIED' as const, approvalRequestId: null, version: next };
    });
  }

  private async executeApproved(tx: Tx, approval: ApprovalRequest, approverId: string) {
    const p = approval.payload as unknown as ChangePayload;
    const def = configDef(p.key);
    const parsed = def?.schema.safeParse(p.value);
    if (!def || !parsed?.success) throw new AppError('APPROVAL_PAYLOAD_INVALID');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`config:${p.key}`}))`;
    const row = await tx.systemConfig.findUnique({ where: { key: p.key } });
    // The value moved on since the request: approving would overwrite a change nobody reviewed.
    if ((row?.version ?? 0) !== p.expectedVersion) {
      throw new AppError('CONFIG_VERSION_CONFLICT', undefined, { currentVersion: row?.version ?? 0 });
    }
    const version = await this.apply(tx, p.key, parsed.data, approverId, p.expectedVersion);
    await this.audit.record(tx, {
      actorType: 'STAFF',
      actorId: approverId,
      action: 'config.changed',
      resourceType: 'system_config',
      resourceId: p.key,
      outcome: 'SUCCESS',
      reason: approval.reason,
      changes: {
        before: row?.value ?? null,
        after: parsed.data as Prisma.InputJsonValue,
        approvalRequestId: approval.id,
        requestedById: approval.requestedById,
      },
    });
    return { key: p.key, version };
  }

  private async apply(
    tx: Tx,
    key: string,
    value: unknown,
    staffId: string,
    version: number,
  ): Promise<number> {
    const def = configDef(key)!;
    const stored = (
      key === 'payouts.paused' && (value as { paused: boolean }).paused
        ? { ...(value as object), at: new Date().toISOString() }
        : value
    ) as Prisma.InputJsonValue;
    await tx.systemConfig.upsert({
      where: { key },
      create: {
        key,
        value: stored,
        description: def.description,
        isSensitive: def.sensitive,
        updatedById: staffId,
        version: 1,
      },
      update: { value: stored, updatedById: staffId, version: { increment: 1 } },
    });
    return version + 1;
  }
}
