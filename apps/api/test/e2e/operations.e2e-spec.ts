/**
 * Phase 5 operations (docs/14 §2–4): the fire drill proves a failing job reaches the dead-letter
 * store, raises an alert, logs it and calls the on-call webhook; replay/discard; the monitor.
 */
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import type { Job } from 'bullmq';
import { DeadLettersService } from '../../src/modules/operations/application/dead-letters.service';
import { SystemFlags } from '../../src/modules/ledger/application/system-flags';
import { idem } from '../helpers/ekub';
import { api } from '../helpers/finance';
import {
  bearer,
  createStaff,
  createTestApp,
  resetRateLimits,
  StaffUser,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;
let server: Server;
const received: Array<Record<string, unknown>> = [];
let operator: StaffUser;
let auditor: StaffUser;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString('utf8')));
    req.on('end', () => {
      received.push(JSON.parse(body) as Record<string, unknown>);
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;
  t = await createTestApp({ ALERT_WEBHOOK_URL: `http://127.0.0.1:${port}/hook` });
  operator = await createStaff(t, 'FINANCE_OPERATOR');
  auditor = await createStaff(t, 'AUDITOR');
});
afterAll(async () => {
  await t.close();
  await new Promise<void>((r) => server.close(() => r()));
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const as = (s: StaffUser) => bearer(s.accessToken);

describe('OPS fire drill: DLQ and alerting', () => {
  it('a deliberately failing job lands in the DLQ, raises one alert, logs it and calls the webhook', async () => {
    await t.http
      .post(api('/admin/operations/fire-drill'))
      .set(as(auditor))
      .send({ note: 'not allowed' })
      .expect(403);
    const drill = await t.http
      .post(api('/admin/operations/fire-drill'))
      .set(as(operator))
      .send({ note: 'Quarterly drill' })
      .expect(202);
    expect(drill.body).toMatchObject({ queue: 'ops', jobId: `fire-drill-${drill.body.drillId}` });

    const dead = await waitFor(() =>
      t.prisma.deadLetterJob.findFirst({ where: { jobId: drill.body.jobId } }),
    );
    expect(dead).toMatchObject({ queue: 'ops', jobName: 'fire-drill', financial: false, status: 'OPEN' });
    expect(dead.failedReason).toContain('FIRE_DRILL');
    const alert = await waitFor(() =>
      t.prisma.operationalAlert.findFirst({ where: { dedupeKey: 'dlq:ops', status: { not: 'RESOLVED' } } }),
    );
    expect(alert).toMatchObject({ kind: 'DLQ_JOB', severity: 'HIGH' });
    const hook = await waitFor(async () => received.find((r) => r.id === alert.id));
    expect(hook).toMatchObject({ kind: 'DLQ_JOB', severity: 'HIGH', source: 'ops', environment: 'test' });
    expect(t.logs.some((l) => l.includes('"alert":true') && l.includes(alert.id))).toBe(true);
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'ops.fire_drill_started', resourceId: drill.body.drillId },
      }),
    ).toBe(1);

    // Visible to read-only staff.
    const list = await t.http
      .get(api('/admin/operations/dead-letters?status=OPEN'))
      .set(as(auditor))
      .expect(200);
    expect(list.body.data.map((d: { id: string }) => d.id)).toContain(dead.id);
    const alerts = await t.http.get(api('/admin/operations/alerts')).set(as(auditor)).expect(200);
    expect(alerts.body.data.map((a: { id: string }) => a.id)).toContain(alert.id);

    // Replay re-enqueues the stored payload once; the drill job fails again into a new row.
    await t.http
      .post(api(`/admin/operations/dead-letters/${dead.id}/replay`))
      .set(as(auditor))
      .set(idem())
      .send({ note: 'Replay after fix' })
      .expect(403);
    const replayed = await t.http
      .post(api(`/admin/operations/dead-letters/${dead.id}/replay`))
      .set(as(operator))
      .set(idem())
      .send({ note: 'Replay after fix' })
      .expect(200);
    expect(replayed.body.status).toBe('REPLAYED');
    const again = await t.http
      .post(api(`/admin/operations/dead-letters/${dead.id}/replay`))
      .set(as(operator))
      .set(idem())
      .send({ note: 'Replay twice' })
      .expect(409);
    expect(again.body.code).toBe('DEAD_LETTER_STATE_INVALID');
    const second = await waitFor(() =>
      t.prisma.deadLetterJob.findFirst({ where: { jobId: `replay-${dead.id}` } }),
    );
    await t.http
      .post(api(`/admin/operations/dead-letters/${second.id}/discard`))
      .set(as(operator))
      .send({ note: 'Drill complete' })
      .expect(200);

    // The second failure bumped the same live alert rather than opening another.
    const bumped = await t.prisma.operationalAlert.findUniqueOrThrow({ where: { id: alert.id } });
    expect(bumped.occurrences).toBeGreaterThanOrEqual(2);
    expect(
      await t.prisma.operationalAlert.count({ where: { dedupeKey: 'dlq:ops', status: { not: 'RESOLVED' } } }),
    ).toBe(1);

    await t.http
      .post(api(`/admin/operations/alerts/${alert.id}/acknowledge`))
      .set(as(operator))
      .send({ note: 'On it' })
      .expect(200);
    const resolved = await t.http
      .post(api(`/admin/operations/alerts/${alert.id}/resolve`))
      .set(as(operator))
      .send({ note: 'Drill finished' })
      .expect(200);
    expect(resolved.body.status).toBe('RESOLVED');
  });

  it('a financial queue failure is CRITICAL', async () => {
    const job = {
      id: `test-${Date.now()}`,
      name: 'execute-payout',
      data: { payoutId: 'x' },
      attemptsMade: 5,
      opts: {},
    };
    await t.app.get(DeadLettersService).capture('payouts', job as unknown as Job, new Error('provider down'));
    const alert = await t.prisma.operationalAlert.findFirstOrThrow({
      where: { dedupeKey: 'dlq:payouts', status: { not: 'RESOLVED' } },
    });
    expect(alert.severity).toBe('CRITICAL');
    const row = await t.prisma.deadLetterJob.findFirstOrThrow({ where: { jobId: job.id } });
    expect(row.financial).toBe(true);
  });

  it('reports queue health', async () => {
    const res = await t.http.get(api('/admin/operations/queues')).set(as(auditor)).expect(200);
    const names = res.body.map((q: { queue: string }) => q.queue);
    expect(names).toEqual(expect.arrayContaining(['ops', 'payments', 'payouts', 'notifications', 'reports']));
  });
});

describe('OPS monitor', () => {
  it('raises an alert while payouts are paused and resolves it once they resume', async () => {
    const flags = t.app.get(SystemFlags);
    await flags.pausePayouts(t.prisma, 'drill');
    const run = await t.http.post(api('/admin/operations/monitor/run')).set(as(operator)).expect(200);
    expect(run.body.find((r: { rule: string }) => r.rule === 'PAYOUTS_PAUSED')).toMatchObject({
      active: true,
    });
    const alert = await t.prisma.operationalAlert.findFirstOrThrow({
      where: { dedupeKey: 'monitor:PAYOUTS_PAUSED', status: 'OPEN' },
    });
    await flags.resumePayouts(t.prisma, operator.userId);
    await t.http.post(api('/admin/operations/monitor/run')).set(as(operator)).expect(200);
    expect((await t.prisma.operationalAlert.findUniqueOrThrow({ where: { id: alert.id } })).status).toBe(
      'RESOLVED',
    );
  });
});
