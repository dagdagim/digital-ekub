import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { metrics, type ObservableResult } from '@opentelemetry/api';
import type { Queue } from 'bullmq';
import { ALL_QUEUES } from '../../../common/queue/queues';
import { OpsMonitor } from './ops-monitor';

const QUEUE_STATES = ['waiting', 'active', 'delayed', 'failed'] as const;

/**
 * Worker-side gauges for Prometheus (infra/monitoring/alerts.yml):
 *
 * * `ekub_ops_rule_value` / `ekub_ops_rule_active` — the ops monitor's rules (docs/14 §2), so
 *   the on-call tool sees the same thresholds the in-app alerts use;
 * * `ekub_ops_monitor_last_run_seconds` — a heartbeat: if the monitor stops running, the
 *   in-app alerts stop too, and only this can notice;
 * * `ekub_queue_jobs` — BullMQ job counts per queue and state.
 *
 * Without OTEL_EXPORTER_OTLP_ENDPOINT the global meter is a no-op and nothing is collected.
 */
@Injectable()
export class OpsMetrics implements OnModuleInit {
  private readonly logger = new Logger(OpsMetrics.name);

  constructor(
    private readonly monitor: OpsMonitor,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit(): void {
    const meter = metrics.getMeter('digital-ekub');

    meter
      .createObservableGauge('ekub.ops.monitor.last_run', {
        unit: 's',
        description: 'Unix time of the last completed ops monitor run in this worker',
      })
      .addCallback((o) => {
        if (this.monitor.last) o.observe(this.monitor.last.at.getTime() / 1000);
      });

    const value = meter.createObservableGauge('ekub.ops.rule.value', {
      description: 'Measured value of each ops monitor rule',
    });
    const active = meter.createObservableGauge('ekub.ops.rule.active', {
      description: '1 when the ops monitor rule is over its threshold',
    });
    value.addCallback((o) => this.observeRules(o, 'value'));
    active.addCallback((o) => this.observeRules(o, 'active'));

    meter
      .createObservableGauge('ekub.queue.jobs', { description: 'BullMQ jobs per queue and state' })
      .addCallback(async (o) => {
        for (const name of ALL_QUEUES) {
          try {
            const q = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
            const counts = await q.getJobCounts(...QUEUE_STATES);
            for (const state of QUEUE_STATES) o.observe(counts[state] ?? 0, { queue: name, state });
          } catch (err) {
            this.logger.warn({ queue: name, err: (err as Error).message }, 'queue metrics unavailable');
          }
        }
      });
  }

  private observeRules(o: ObservableResult, what: 'value' | 'active'): void {
    for (const s of this.monitor.last?.states ?? []) {
      const attrs = { rule: s.rule, severity: s.severity };
      o.observe(what === 'value' ? s.value : s.active ? 1 : 0, attrs);
    }
  }
}
