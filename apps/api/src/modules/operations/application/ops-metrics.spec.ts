import { getQueueToken } from '@nestjs/bullmq';
import type { ModuleRef } from '@nestjs/core';
import { metrics } from '@opentelemetry/api';
import { MeterProvider, MetricReader, type ResourceMetrics } from '@opentelemetry/sdk-metrics';
import { ALL_QUEUES } from '../../../common/queue/queues';
import { OpsMetrics } from './ops-metrics';
import type { OpsMonitor } from './ops-monitor';

class TestReader extends MetricReader {
  protected async onShutdown(): Promise<void> {}
  protected async onForceFlush(): Promise<void> {}
}

type Point = { name: string; value: number; attributes: Record<string, unknown> };

function points(rm: ResourceMetrics): Point[] {
  return rm.scopeMetrics.flatMap((s) =>
    s.metrics.flatMap((m) =>
      m.dataPoints.map((p) => ({
        name: m.descriptor.name,
        value: p.value as number,
        attributes: p.attributes,
      })),
    ),
  );
}

describe('OpsMetrics', () => {
  let reader: TestReader;
  let provider: MeterProvider;

  beforeEach(() => {
    reader = new TestReader();
    provider = new MeterProvider({ readers: [reader] });
    metrics.setGlobalMeterProvider(provider);
  });

  afterEach(async () => {
    metrics.disable();
    await provider.shutdown();
  });

  function setup(last: OpsMonitor['last'], failQueue?: string) {
    const monitor = { last } as OpsMonitor;
    const moduleRef = {
      get: (token: string) => {
        if (failQueue && token === getQueueToken(failQueue)) throw new Error('no such queue');
        return { getJobCounts: async () => ({ waiting: 3, active: 1, delayed: 0, failed: 2 }) };
      },
    } as unknown as ModuleRef;
    new OpsMetrics(monitor, moduleRef).onModuleInit();
  }

  it('exports the monitor heartbeat and every rule with its value and state', async () => {
    const at = new Date('2026-12-18T09:00:00Z');
    setup({
      at,
      states: [
        { rule: 'PAYMENTS_STUCK', active: true, severity: 'HIGH', value: 4, threshold: 0 },
        { rule: 'PAYOUTS_PAUSED', active: false, severity: 'CRITICAL', value: 0, threshold: 0 },
      ],
    });
    const all = points((await reader.collect()).resourceMetrics);

    expect(all.find((p) => p.name === 'ekub.ops.monitor.last_run')?.value).toBe(at.getTime() / 1000);
    expect(all.filter((p) => p.name === 'ekub.ops.rule.value')).toEqual([
      { name: 'ekub.ops.rule.value', value: 4, attributes: { rule: 'PAYMENTS_STUCK', severity: 'HIGH' } },
      { name: 'ekub.ops.rule.value', value: 0, attributes: { rule: 'PAYOUTS_PAUSED', severity: 'CRITICAL' } },
    ]);
    expect(all.filter((p) => p.name === 'ekub.ops.rule.active').map((p) => p.value)).toEqual([1, 0]);
  });

  it('reports nothing for the monitor before its first run (the heartbeat alert sees it absent)', async () => {
    setup(null);
    const names = points((await reader.collect()).resourceMetrics).map((p) => p.name);
    expect(names).not.toContain('ekub.ops.monitor.last_run');
    expect(names).not.toContain('ekub.ops.rule.value');
  });

  it('exports job counts per queue and state, skipping a queue that cannot be read', async () => {
    const broken = ALL_QUEUES[0];
    setup(null, broken);
    const jobs = points((await reader.collect()).resourceMetrics).filter((p) => p.name === 'ekub.queue.jobs');
    expect(jobs).toHaveLength((ALL_QUEUES.length - 1) * 4);
    expect(jobs.some((p) => p.attributes.queue === broken)).toBe(false);
    expect(jobs.find((p) => p.attributes.state === 'failed')?.value).toBe(2);
  });
});
