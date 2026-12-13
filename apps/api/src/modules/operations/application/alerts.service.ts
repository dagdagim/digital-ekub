import { Injectable, Logger } from '@nestjs/common';
import type { AlertStatus, OperationalAlert, Prisma, RiskSeverity } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { isKnownPrismaError } from '../../ekub/application/groups.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';

export interface RaiseAlert {
  kind: string;
  severity: RiskSeverity;
  source: string;
  message: string;
  /** Identifiers and counts only. */
  details: Record<string, unknown>;
  /** One live alert per key; repeats bump `occurrences`. */
  dedupeKey: string;
}

const RANK: Record<RiskSeverity, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
/** A still-open alert is announced again at most this often (paging repeat). */
const RENOTIFY_MS = 60 * 60_000;

/**
 * Operational alerts (docs/14 §2). Every alert is stored (the admin operations view) and
 * announced: an error-level `alert` log line, which log-based alerting and Sentry pick up, and
 * an optional webhook to the on-call tool. Payloads never carry PII.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger('Alerts');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async raise(a: RaiseAlert): Promise<OperationalAlert> {
    const now = this.clock.now();
    for (let attempt = 0; attempt < 3; attempt++) {
      const live = await this.prisma.operationalAlert.findFirst({
        where: { dedupeKey: a.dedupeKey, status: { not: 'RESOLVED' } },
      });
      if (live) {
        const escalated = RANK[a.severity] > RANK[live.severity];
        const updated = await this.prisma.operationalAlert.update({
          where: { id: live.id },
          data: {
            occurrences: { increment: 1 },
            lastSeenAt: now,
            message: a.message.slice(0, 500),
            details: a.details as Prisma.InputJsonValue,
            ...(escalated && { severity: a.severity }),
          },
        });
        const stale = !live.notifiedAt || now.getTime() - live.notifiedAt.getTime() > RENOTIFY_MS;
        if (escalated || (stale && live.status === 'OPEN')) await this.announce(updated);
        return updated;
      }
      try {
        const created = await this.prisma.operationalAlert.create({
          data: {
            kind: a.kind,
            severity: a.severity,
            source: a.source.slice(0, 64),
            message: a.message.slice(0, 500),
            details: a.details as Prisma.InputJsonValue,
            dedupeKey: a.dedupeKey.slice(0, 200),
            firstSeenAt: now,
            lastSeenAt: now,
          },
        });
        await this.announce(created);
        return created;
      } catch (err) {
        if (!isKnownPrismaError(err, 'P2002')) throw err; // raced with another raise: bump it
      }
    }
    throw new Error('alert dedupe kept conflicting');
  }

  /** Closes the live alert for a monitor rule whose condition has cleared. */
  async autoResolve(dedupeKey: string): Promise<boolean> {
    const res = await this.prisma.operationalAlert.updateMany({
      where: { dedupeKey, status: { not: 'RESOLVED' } },
      data: { status: 'RESOLVED', resolvedAt: this.clock.now(), note: 'Condition cleared' },
    });
    return res.count > 0;
  }

  private async announce(alert: OperationalAlert): Promise<void> {
    this.logger.error(
      {
        alert: true,
        alertId: alert.id,
        kind: alert.kind,
        severity: alert.severity,
        source: alert.source,
        occurrences: alert.occurrences,
      },
      `ALERT ${alert.severity} ${alert.kind}: ${alert.message}`,
    );
    const url = this.config.get('ALERT_WEBHOOK_URL');
    if (url) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: alert.id,
            kind: alert.kind,
            severity: alert.severity,
            source: alert.source,
            message: alert.message,
            occurrences: alert.occurrences,
            firstSeenAt: alert.firstSeenAt,
            environment: this.config.get('NODE_ENV'),
          }),
          signal: AbortSignal.timeout(5_000),
        });
        if (!res.ok) this.logger.warn({ status: res.status, alertId: alert.id }, 'alert webhook refused');
      } catch (err) {
        this.logger.warn({ err: (err as Error).message, alertId: alert.id }, 'alert webhook unreachable');
      }
    }
    await this.prisma.operationalAlert.update({
      where: { id: alert.id },
      data: { notifiedAt: this.clock.now() },
    });
  }

  // ---------------------------------------------------------------- admin

  async list(q: {
    status?: AlertStatus;
    severity?: RiskSeverity;
    kind?: string;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.operationalAlert.findMany({
      where: {
        ...(q.status && { status: q.status }),
        ...(q.severity && { severity: q.severity }),
        ...(q.kind && { kind: q.kind }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => r,
      (r) => ({ id: r.id }),
    );
  }

  async acknowledge(staff: Principal, id: string, note: string | undefined) {
    return this.decide(staff, id, 'ACKNOWLEDGED', note);
  }

  async resolve(staff: Principal, id: string, note: string | undefined) {
    return this.decide(staff, id, 'RESOLVED', note);
  }

  private async decide(staff: Principal, id: string, to: 'ACKNOWLEDGED' | 'RESOLVED', note?: string) {
    return this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM operational_alerts WHERE id = ${id}::uuid FOR UPDATE`;
      const alert = await tx.operationalAlert.findUnique({ where: { id } });
      if (!alert) throw new AppError('NOT_FOUND');
      if (alert.status === 'RESOLVED' || alert.status === to) throw new AppError('ALERT_STATE_INVALID');
      const now = this.clock.now();
      const updated = await tx.operationalAlert.update({
        where: { id },
        data: {
          status: to,
          note: note?.slice(0, 1000) ?? alert.note,
          ...(to === 'ACKNOWLEDGED'
            ? { acknowledgedById: staff.userId, acknowledgedAt: now }
            : {
                resolvedById: staff.userId,
                resolvedAt: now,
                ...(!alert.acknowledgedAt && { acknowledgedById: staff.userId, acknowledgedAt: now }),
              }),
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: to === 'ACKNOWLEDGED' ? 'ops.alert_acknowledged' : 'ops.alert_resolved',
        resourceType: 'operational_alert',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: note,
      });
      return updated;
    });
  }
}
