import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { LedgerBook, Prisma, ReportJob } from '@prisma/client';
import { Queue } from 'bullmq';
import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import { OBJECT_STORAGE, ObjectStorage } from '../../files/infrastructure/object-storage';
import { LedgerService } from '../../ledger/application/ledger.service';
import { OpsJobs } from '../../operations/application/ops-jobs';
import { EntitlementsService } from '../../users/application/entitlements.service';
import { AuditLogsService } from './audit-logs.service';

export const ADMIN_REPORTS = ['TRANSACTIONS', 'PAYOUTS', 'DISPUTES', 'AUDIT_LOG', 'TRIAL_BALANCE'] as const;
export const ORGANIZER_REPORTS = ['CONTRIBUTION_STATEMENT', 'ROUND_SUMMARY', 'MEMBER_STANDING'] as const;
export type AdminReport = (typeof ADMIN_REPORTS)[number];
export type OrganizerReport = (typeof ORGANIZER_REPORTS)[number];

/** Hard row cap per export; larger ranges are split by the requester. */
const MAX_ROWS = 100_000;
const MAX_RANGE_DAYS = 366;

interface AdminParams {
  from?: string;
  to?: string;
  groupId?: string;
  book?: LedgerBook;
}

type Cell = string | number | bigint | Date | null | undefined;

/**
 * CSV text for one cell. Cells a spreadsheet would evaluate (=, +, -, @, tab, CR) get a leading
 * apostrophe (CSV injection), except plain numbers such as "-100.00".
 */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  // BOM so spreadsheet tools read Amharic names as UTF-8.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const money = (santim: bigint | null | undefined) =>
  santim === null || santim === undefined ? '' : Money.ofSantim(santim).toDecimalString();

/**
 * Asynchronous CSV exports (docs/05 §14–15): a ReportJob row, a `reports` queue job, and a private
 * REPORT_EXPORT file served through a 60-second download link to the requester only. Admin
 * exports and downloads are audited; files expire after REPORT_RETENTION_HOURS.
 */
@Injectable()
export class ReportsService implements OnModuleInit {
  private readonly logger = new Logger('Reports');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly files: FilesService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly ledger: LedgerService,
    private readonly auditLogs: AuditLogsService,
    private readonly entitlements: EntitlementsService,
    private readonly opsJobs: OpsJobs,
    private readonly audit: AuditService,
    @InjectQueue(Queues.REPORTS) private readonly queue: Queue<{ reportId: string }>,
  ) {}

  onModuleInit(): void {
    this.opsJobs.register('reports-expire', { everyMs: 60 * 60_000, run: () => this.expire() });
  }

  async requestAdmin(staff: Principal, input: { type: AdminReport } & AdminParams, client: ClientInfo) {
    const from = input.from ? new Date(input.from) : undefined;
    const to = input.to ? new Date(input.to) : undefined;
    if (input.type !== 'TRIAL_BALANCE') {
      if (!from || !to || !(from < to) || to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
        throw new AppError('VALIDATION_FAILED', `from < to, at most ${MAX_RANGE_DAYS} days apart`, {}, [
          { field: 'from', code: 'RANGE' },
        ]);
      }
    }
    const job = await this.prisma.inTransaction(async (tx) => {
      const created = await tx.reportJob.create({
        data: {
          requestedById: staff.userId,
          scope: 'ADMIN',
          groupId: input.groupId ?? null,
          type: input.type,
          format: 'CSV',
          params: {
            from: input.from,
            to: input.to,
            groupId: input.groupId,
            book: input.book,
          } as Prisma.InputJsonValue,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'report.requested',
        resourceType: 'report',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: {
          type: input.type,
          from: input.from ?? null,
          to: input.to ?? null,
          groupId: input.groupId ?? null,
        },
        ...clientAudit(client),
      });
      return created;
    });
    await this.enqueue(job.id);
    return this.view(job);
  }

  async requestOrganizer(principal: Principal, groupId: string, type: OrganizerReport) {
    await this.requireGroupManager(principal.userId, groupId);
    const ent = await this.entitlements.of(principal.userId);
    if (!ent.reports.includes(type))
      throw new AppError('PLAN_ENTITLEMENT_REQUIRED', undefined, { report: type });
    const job = await this.prisma.reportJob.create({
      data: {
        requestedById: principal.userId,
        scope: 'ORGANIZER',
        groupId,
        type,
        format: 'CSV',
        params: {},
      },
    });
    await this.enqueue(job.id);
    return this.view(job);
  }

  async get(principal: Principal, id: string, scope: 'ADMIN' | 'ORGANIZER', client: ClientInfo) {
    const job = await this.prisma.reportJob.findUnique({ where: { id }, include: { file: true } });
    if (!job || job.scope !== scope || job.requestedById !== principal.userId)
      throw new AppError('NOT_FOUND');
    const base = this.view(job);
    if (job.status !== 'READY' || !job.file || (job.expiresAt && job.expiresAt <= this.clock.now()))
      return base;
    const link = await this.files.downloadUrl(job.file, `${job.type.toLowerCase()}-${job.id}.csv`);
    if (scope === 'ADMIN') {
      await this.audit.recordStandalone({
        actorType: 'STAFF',
        actorId: principal.userId,
        action: 'report.downloaded',
        resourceType: 'report',
        resourceId: job.id,
        outcome: 'SUCCESS',
        changes: { type: job.type, rows: job.rowCount },
        ...clientAudit(client),
      });
    }
    return { ...base, downloadUrl: link.url, downloadExpiresAt: link.expiresAt };
  }

  /** `reports` queue worker step. */
  async generate(reportId: string): Promise<void> {
    const claimed = await this.prisma.reportJob.updateMany({
      where: { id: reportId, status: 'QUEUED' },
      data: { status: 'RUNNING' },
    });
    if (claimed.count === 0) return;
    const job = await this.prisma.reportJob.findUniqueOrThrow({ where: { id: reportId } });
    try {
      const { header, rows } = await this.build(job);
      if (rows.length > MAX_ROWS) throw new AppError('REPORT_TYPE_INVALID', `More than ${MAX_ROWS} rows`);
      const body = Buffer.from(toCsv(header, rows), 'utf8');
      const key = `reports/${randomUUID()}.csv`;
      await this.storage.write('private', key, body, 'text/csv; charset=utf-8');
      const now = this.clock.now();
      await this.prisma.$transaction(async (tx) => {
        const file = await tx.fileObject.create({
          data: {
            ownerId: job.requestedById,
            purpose: 'REPORT_EXPORT',
            bucket: this.storage.bucketName('private'),
            objectKey: key,
            contentType: 'text/csv',
            sizeBytes: body.length,
            sha256: createHash('sha256').update(body).digest('hex'),
            scanStatus: 'CLEAN', // generated by us from database rows, never user bytes
          },
        });
        await tx.reportJob.update({
          where: { id: job.id },
          data: {
            status: 'READY',
            fileId: file.id,
            rowCount: rows.length,
            completedAt: now,
            expiresAt: addHours(now, this.config.get('REPORT_RETENTION_HOURS')),
          },
        });
      });
    } catch (err) {
      this.logger.error({ err, reportId }, 'report generation failed');
      await this.prisma.reportJob.update({
        where: { id: reportId },
        data: {
          status: 'FAILED',
          error: (err as Error).message.slice(0, 500),
          completedAt: this.clock.now(),
        },
      });
    }
  }

  /** Deletes expired export objects; the ReportJob row stays as the record. */
  async expire(): Promise<{ expired: number }> {
    const due = await this.prisma.reportJob.findMany({
      where: { status: 'READY', expiresAt: { lte: this.clock.now() } },
      include: { file: true },
      take: 200,
    });
    for (const job of due) {
      if (job.file && !job.file.purgedAt) {
        await this.storage.delete('private', job.file.objectKey);
        await this.prisma.fileObject.update({
          where: { id: job.file.id },
          data: { purgedAt: this.clock.now() },
        });
      }
      await this.prisma.reportJob.update({ where: { id: job.id }, data: { status: 'EXPIRED' } });
    }
    return { expired: due.length };
  }

  // ---------------------------------------------------------------- builders

  private async build(job: ReportJob): Promise<{ header: string[]; rows: Cell[][] }> {
    const p = (job.params ?? {}) as AdminParams;
    const range = p.from && p.to ? { gte: new Date(p.from), lt: new Date(p.to) } : undefined;
    switch (job.type) {
      case 'TRANSACTIONS': {
        const rows = await this.prisma.paymentTransaction.findMany({
          where: {
            createdAt: range,
            ...(p.groupId && { obligation: { groupId: p.groupId } }),
          },
          include: { provider: { select: { code: true } } },
          orderBy: { createdAt: 'asc' },
          take: MAX_ROWS + 1,
        });
        return {
          header: [
            'id',
            'created_at',
            'reference',
            'provider',
            'direction',
            'purpose',
            'status',
            'amount',
            'currency',
            'payer_user_id',
            'verified_at',
          ],
          rows: rows.map((r) => [
            r.id,
            r.createdAt,
            r.reference,
            r.provider.code,
            r.direction,
            r.purpose,
            r.status,
            money(r.amount),
            r.currency,
            r.payerUserId,
            r.verifiedAt,
          ]),
        };
      }
      case 'PAYOUTS': {
        const rows = await this.prisma.payoutRequest.findMany({
          where: { createdAt: range, ...(p.groupId && { groupId: p.groupId }) },
          include: {
            round: { select: { roundNumber: true } },
            recipient: { select: { userId: true } },
            _count: { select: { approvals: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: MAX_ROWS + 1,
        });
        return {
          header: [
            'id',
            'created_at',
            'group_id',
            'round_number',
            'status',
            'amount',
            'recipient_user_id',
            'approvals',
            'decided_at',
          ],
          rows: rows.map((r) => [
            r.id,
            r.createdAt,
            r.groupId,
            r.round.roundNumber,
            r.status,
            money(r.amount),
            r.recipient.userId,
            r._count.approvals,
            r.decidedAt,
          ]),
        };
      }
      case 'DISPUTES': {
        const rows = await this.prisma.dispute.findMany({
          where: { createdAt: range, ...(p.groupId && { groupId: p.groupId }) },
          orderBy: { createdAt: 'asc' },
          take: MAX_ROWS + 1,
        });
        return {
          header: [
            'id',
            'reference',
            'created_at',
            'category',
            'status',
            'priority',
            'escalation_level',
            'group_id',
            'sla_due_at',
            'resolved_at',
            'resolution_code',
          ],
          rows: rows.map((d) => [
            d.id,
            d.referenceCode,
            d.createdAt,
            d.category,
            d.status,
            d.priority,
            d.escalationLevel,
            d.groupId,
            d.slaDueAt,
            d.resolvedAt,
            d.resolutionCode,
          ]),
        };
      }
      case 'AUDIT_LOG': {
        const rows = await this.prisma.auditLog.findMany({
          where: this.auditLogs.where({ from: range?.gte, to: range?.lt, groupId: p.groupId }),
          orderBy: { id: 'asc' },
          take: MAX_ROWS + 1,
        });
        return {
          header: [
            'id',
            'occurred_at',
            'actor_type',
            'actor_id',
            'action',
            'resource_type',
            'resource_id',
            'group_id',
            'outcome',
            'reason',
            'hash',
          ],
          rows: rows.map((a) => [
            a.id,
            a.occurredAt,
            a.actorType,
            a.actorId,
            a.action,
            a.resourceType,
            a.resourceId,
            a.groupId,
            a.outcome,
            a.reason,
            a.hash,
          ]),
        };
      }
      case 'TRIAL_BALANCE': {
        const tb = await this.ledger.trialBalance(p.book ?? 'CUSTODY', p.to ? new Date(p.to) : undefined);
        return {
          header: ['account', 'type', 'debit_total', 'credit_total', 'balance'],
          rows: [
            ...tb.accounts.map((r) => [
              r.code,
              r.type,
              r.debitTotal.toDecimalString(),
              r.creditTotal.toDecimalString(),
              r.balance.toDecimalString(),
            ]),
            [
              'TOTAL',
              '',
              tb.totalDebits.toDecimalString(),
              tb.totalCredits.toDecimalString(),
              tb.balanced ? 'BALANCED' : 'UNBALANCED',
            ],
          ],
        };
      }
      case 'CONTRIBUTION_STATEMENT': {
        const rows = await this.prisma.contribution.findMany({
          where: { obligation: { groupId: job.groupId! } },
          include: {
            obligation: { select: { round: { select: { roundNumber: true } } } },
            payer: {
              select: { profile: { select: { givenName: true, fatherName: true, displayName: true } } },
            },
          },
          orderBy: { paidAt: 'asc' },
          take: MAX_ROWS + 1,
        });
        return {
          header: [
            'round_number',
            'member',
            'amount',
            'evidence',
            'method',
            'status',
            'paid_at',
            'confirmed_at',
          ],
          rows: rows.map((c) => [
            c.obligation.round.roundNumber,
            memberName(c.payer.profile),
            money(c.amount),
            c.evidenceClass,
            c.offPlatformMethod,
            c.status,
            c.paidAt,
            c.confirmedAt,
          ]),
        };
      }
      case 'ROUND_SUMMARY': {
        const rounds = await this.prisma.round.findMany({
          where: { groupId: job.groupId! },
          include: {
            obligations: {
              select: {
                amountDue: true,
                contributions: { where: { status: 'CONFIRMED' }, select: { amount: true } },
              },
            },
            recipient: {
              select: {
                user: {
                  select: { profile: { select: { givenName: true, fatherName: true, displayName: true } } },
                },
              },
            },
          },
          orderBy: { roundNumber: 'asc' },
        });
        return {
          header: [
            'round_number',
            'status',
            'deadline',
            'expected',
            'collected',
            'recipient',
            'payout_amount',
            'completed_at',
          ],
          rows: rounds.map((r) => [
            r.roundNumber,
            r.status,
            r.contributionDeadline,
            money(r.obligations.reduce((a, o) => a + o.amountDue, 0n)),
            money(r.obligations.reduce((a, o) => a + o.contributions.reduce((b, c) => b + c.amount, 0n), 0n)),
            r.recipient ? memberName(r.recipient.user.profile) : '',
            money(r.payoutAmount),
            r.completedAt,
          ]),
        };
      }
      case 'MEMBER_STANDING': {
        const members = await this.prisma.membership.findMany({
          where: { groupId: job.groupId!, status: { notIn: ['REPLACED'] } },
          include: {
            user: {
              select: { profile: { select: { givenName: true, fatherName: true, displayName: true } } },
            },
            obligations: {
              select: {
                status: true,
                contributions: { where: { status: 'CONFIRMED' }, select: { amount: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        });
        return {
          header: ['member', 'role', 'status', 'settled', 'overdue', 'defaulted', 'total_paid'],
          rows: members.map((m) => [
            memberName(m.user.profile),
            m.role,
            m.status,
            m.obligations.filter((o) => o.status === 'SETTLED').length,
            m.obligations.filter((o) => o.status === 'OVERDUE').length,
            m.obligations.filter((o) => o.status === 'DEFAULTED').length,
            money(m.obligations.reduce((a, o) => a + o.contributions.reduce((b, c) => b + c.amount, 0n), 0n)),
          ]),
        };
      }
      default:
        throw new AppError('REPORT_TYPE_INVALID');
    }
  }

  private async enqueue(id: string): Promise<void> {
    await this.queue.add('generate-report', { reportId: id }, { jobId: `report-${id}`, attempts: 3 });
  }

  private async requireGroupManager(userId: string, groupId: string): Promise<void> {
    const m = await this.prisma.membership.findFirst({
      where: {
        groupId,
        userId,
        role: { in: ['ORGANIZER', 'GROUP_ADMIN'] },
        status: { in: ['CONFIRMED', 'ACTIVE', 'COMPLETED'] },
      },
      select: { id: true },
    });
    if (!m) throw new AppError('NOT_FOUND');
  }

  private view(job: ReportJob) {
    return {
      id: job.id,
      type: job.type,
      format: job.format,
      status: job.status,
      groupId: job.groupId,
      rowCount: job.rowCount,
      error: job.status === 'FAILED' ? job.error : null,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
      expiresAt: job.expiresAt,
      downloadUrl: null as string | null,
      downloadExpiresAt: null as Date | null,
    };
  }
}

/** First name and father's initial: enough for a group statement, no more. */
function memberName(p: { givenName: string; fatherName: string; displayName: string | null } | null): string {
  if (!p) return 'Member';
  return p.displayName ?? `${p.givenName} ${p.fatherName.charAt(0)}.`;
}
