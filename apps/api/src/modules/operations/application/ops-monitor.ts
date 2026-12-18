import { Injectable, OnModuleInit } from '@nestjs/common';
import type { RiskSeverity } from '@prisma/client';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { addHours, addMinutes, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { SystemFlags } from '../../ledger/application/system-flags';
import { SmsMeter } from '../../notifications/application/sms-meter';
import { AlertsService } from './alerts.service';
import { OpsJobs } from './ops-jobs';

export interface RuleState {
  rule: string;
  active: boolean;
  severity: RiskSeverity;
  value: number;
  threshold: number;
}

interface Rule {
  rule: string;
  severity: RiskSeverity;
  message: (value: number) => string;
  threshold: () => number;
  measure: (now: Date) => Promise<number>;
}

/**
 * The alert rules of docs/14 §2 that the database can answer. Runs every five minutes; an active
 * rule raises (or bumps) its alert, a cleared rule resolves it automatically.
 */
@Injectable()
export class OpsMonitor implements OnModuleInit {
  private readonly rules: Rule[];

  /** The last completed run in this process (exported as metrics by OpsMetrics). */
  last: { at: Date; states: RuleState[] } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly alerts: AlertsService,
    private readonly flags: SystemFlags,
    private readonly sms: SmsMeter,
    private readonly jobs: OpsJobs,
  ) {
    this.rules = [
      {
        rule: 'PAYMENTS_STUCK',
        severity: 'HIGH',
        threshold: () => 0,
        message: (v) =>
          `${v} payment(s) pending at the provider for over ${this.config.get('OPS_STUCK_PAYMENT_MINUTES')} minutes`,
        measure: (now) =>
          this.prisma.paymentTransaction.count({
            where: {
              status: { in: ['CREATED', 'PENDING_PROVIDER'] },
              createdAt: { lt: addMinutes(now, -this.config.get('OPS_STUCK_PAYMENT_MINUTES')) },
            },
          }),
      },
      {
        rule: 'NEEDS_REVIEW_BACKLOG',
        severity: 'HIGH',
        threshold: () => this.config.get('OPS_NEEDS_REVIEW_ALERT_COUNT'),
        message: (v) => `${v} payments and payouts are waiting for finance review`,
        measure: async () =>
          (await this.prisma.paymentTransaction.count({ where: { status: 'NEEDS_REVIEW' } })) +
          (await this.prisma.payout.count({ where: { status: 'NEEDS_REVIEW' } })),
      },
      {
        rule: 'PAYOUTS_PAST_SLA',
        severity: 'CRITICAL',
        threshold: () => 0,
        message: (v) => `${v} submitted payout(s) unconfirmed past the SLA`,
        measure: (now) =>
          this.prisma.payout.count({
            where: {
              status: 'SUBMITTED',
              submittedAt: { lt: addHours(now, -this.config.get('PAYOUT_CONFIRMATION_SLA_HOURS')) },
            },
          }),
      },
      {
        rule: 'WEBHOOK_FORGERY_SPIKE',
        severity: 'HIGH',
        threshold: () => this.config.get('OPS_WEBHOOK_FORGERY_ALERT_COUNT'),
        message: (v) => `${v} webhooks with invalid signatures in 10 minutes`,
        measure: (now) =>
          this.prisma.paymentWebhook.count({
            where: { status: 'SIGNATURE_INVALID', receivedAt: { gt: addMinutes(now, -10) } },
          }),
      },
      {
        rule: 'RECON_UNRESOLVED_AGED',
        severity: 'HIGH',
        threshold: () => 0,
        message: (v) =>
          `${v} reconciliation record(s) unresolved for over ${this.config.get('OPS_RECON_UNRESOLVED_HOURS')} hours`,
        measure: (now) =>
          this.prisma.reconciliationRecord.count({
            where: {
              resolution: { in: ['UNRESOLVED', 'ESCALATED'] },
              createdAt: { lt: addHours(now, -this.config.get('OPS_RECON_UNRESOLVED_HOURS')) },
            },
          }),
      },
      {
        rule: 'SMS_VOLUME',
        severity: 'HIGH',
        threshold: () => this.config.get('SMS_HOURLY_ALERT_THRESHOLD'),
        message: (v) => `${v} SMS sent this hour (possible SMS pumping)`,
        measure: (now) => this.sms.lastHour(now),
      },
      {
        rule: 'PAYOUTS_PAUSED',
        severity: 'CRITICAL',
        threshold: () => 0,
        message: () => 'Payouts are paused (kill switch set)',
        measure: async () => ((await this.flags.payoutsPaused()).paused ? 1 : 0),
      },
      {
        rule: 'FINANCIAL_DEAD_LETTERS',
        severity: 'CRITICAL',
        threshold: () => 0,
        message: (v) => `${v} financial job(s) in dead letters awaiting an operator`,
        measure: () => this.prisma.deadLetterJob.count({ where: { status: 'OPEN', financial: true } }),
      },
    ];
  }

  onModuleInit(): void {
    this.jobs.register('ops-monitor', { everyMs: 5 * 60_000, run: () => this.run() });
  }

  async run(): Promise<RuleState[]> {
    const now = this.clock.now();
    const states: RuleState[] = [];
    for (const r of this.rules) {
      const value = await r.measure(now);
      const threshold = r.threshold();
      const active = value > threshold;
      const dedupeKey = `monitor:${r.rule}`;
      if (active) {
        await this.alerts.raise({
          kind: r.rule,
          severity: r.severity,
          source: 'ops-monitor',
          message: r.message(value),
          details: { value, threshold },
          dedupeKey,
        });
      } else {
        await this.alerts.autoResolve(dedupeKey);
      }
      states.push({ rule: r.rule, active, severity: r.severity, value, threshold });
    }
    this.last = { at: now, states };
    return states;
  }
}
