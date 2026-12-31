import { getQueueToken } from '@nestjs/bullmq';
import { DbQueue } from '../../src/common/queue/serverless/db-queue';
import { ServerlessJobRunner } from '../../src/common/queue/serverless/serverless-job-runner';
import { Queues } from '../../src/common/queue/queues';
import { bearer, createTestApp, registerUser, resetRateLimits, TestApp, waitFor } from '../helpers/test-app';

/**
 * DEPLOY_TARGET=vercel: no BullMQ worker. Jobs live in Postgres and run after changing requests
 * and on the protected scheduled run.
 */
describe('Serverless job mode (Vercel)', () => {
  const SECRET = 'test-jobs-run-secret-0123456789abcdef';
  let t: TestApp;
  let runner: ServerlessJobRunner;

  beforeAll(async () => {
    t = await createTestApp({ DEPLOY_TARGET: 'vercel', JOBS_RUN_SECRET: SECRET, MALWARE_SCANNER: 'strict' });
    runner = t.app.get(ServerlessJobRunner);
  });
  afterAll(async () => {
    await runner.idle();
    // The fire drill below opens a "dlq:ops" alert; later suites share the database and expect
    // their own drill to raise (and send) a fresh one.
    await t.prisma.operationalAlert.deleteMany({ where: { dedupeKey: 'dlq:ops' } });
    await t.close();
  });
  beforeEach(() => resetRateLimits(t));

  it('sends the sign-up code right after the request, and keeps no readable OTP in the database', async () => {
    const user = await registerUser(t); // waits for the OTP SMS in the sink
    expect(user.accessToken).toBeTruthy();
    await runner.idle();
    const critical = await t.prisma.serverlessJob.findMany({
      where: { queue: Queues.NOTIFICATIONS_CRITICAL },
    });
    // Sent OTP jobs are deleted; anything still queued is sealed, never plain JSON.
    for (const row of critical) {
      expect(row.data).toBeNull();
      if (row.status === 'DONE' || row.status === 'FAILED') expect(row.sealedData).toBeNull();
    }
    const bull = t.app.get(getQueueToken(Queues.NOTIFICATIONS_CRITICAL));
    expect(bull).toBeInstanceOf(DbQueue);
  });

  it('refuses the scheduled run without the right secret', async () => {
    await t.http.post('/api/v1/internal/jobs/run').expect(401);
    await t.http.get('/api/v1/internal/jobs/run').set('Authorization', 'Bearer wrong').expect(401);
    await t.http.post('/api/v1/internal/jobs/run').set('Authorization', SECRET).expect(401);
  });

  it('runs due repeating jobs on the scheduled run, once per due time', async () => {
    const first = await t.http
      .post('/api/v1/internal/jobs/run')
      .set('Authorization', `Bearer ${SECRET}`)
      .expect(200);
    expect(first.body.scheduled).toBeGreaterThan(0);
    const schedules = await t.prisma.serverlessJobSchedule.findMany();
    const ids = schedules.map((s) => s.schedulerId);
    expect(ids).toEqual(expect.arrayContaining(['outbox-relay', 'rounds-tick', 'maintenance-tick']));
    // Daily jobs wait for their time; interval jobs are pushed into the future after running.
    const nightly = schedules.find(
      (s) => s.schedulerId.includes('reconcil') || s.queue === Queues.LEDGER_INTEGRITY,
    );
    expect(nightly?.lastRunAt ?? null).toBeNull();
    const rounds = await t.prisma.serverlessJob.findMany({
      where: { queue: Queues.ROUNDS, repeatJobKey: 'rounds-tick' },
    });
    expect(rounds.length).toBeGreaterThan(0);
    expect(rounds.every((j) => j.status === 'DONE')).toBe(true);

    // Vercel Cron backstop uses GET. The one-minute round timer is not due again yet (only
    // second-level schedules such as the outbox relay may be).
    await t.http.get('/api/v1/internal/jobs/run').set('Authorization', `Bearer ${SECRET}`).expect(200);
    const roundsAfter = await t.prisma.serverlessJob.count({
      where: { queue: Queues.ROUNDS, repeatJobKey: 'rounds-tick' },
    });
    expect(roundsAfter).toBe(rounds.length);
  });

  it('retries failed jobs with backoff and dead-letters them when attempts run out', async () => {
    const ops = t.app.get<DbQueue>(getQueueToken(Queues.OPS));
    // A deliberate failure (fire drill) is unrecoverable: one try, then a dead letter.
    await ops.add(
      'fire-drill',
      { drillId: 'serverless-test' },
      { jobId: 'drill-serverless-test', attempts: 3 },
    );
    await runner.kick(10_000);
    const drill = await t.prisma.serverlessJob.findUniqueOrThrow({
      where: { queue_jobKey: { queue: Queues.OPS, jobKey: 'drill-serverless-test' } },
    });
    expect(drill.status).toBe('FAILED');
    expect(drill.attemptsMade).toBe(1);
    const dead = await waitFor(() =>
      t.prisma.deadLetterJob.findUnique({
        where: { queue_jobId: { queue: Queues.OPS, jobId: 'drill-serverless-test' } },
      }),
    );
    expect(dead.failedReason).toMatch(/FIRE_DRILL/);

    // An ordinary failure is retried later, with the backoff delay.
    const files = t.app.get<DbQueue>(getQueueToken(Queues.FILES));
    await files.add(
      'scan-upload',
      { fileId: '00000000-0000-7000-8000-000000000000' },
      { jobId: 'scan-missing', attempts: 2 },
    );
    const before = Date.now();
    await runner.kick(10_000);
    const scan = await t.prisma.serverlessJob.findUniqueOrThrow({
      where: { queue_jobKey: { queue: Queues.FILES, jobKey: 'scan-missing' } },
    });
    if (scan.status === 'WAITING') {
      expect(scan.attemptsMade).toBe(1);
      expect(scan.runAt.getTime()).toBeGreaterThanOrEqual(before + 4_000);
    } else {
      // The processor may treat a missing file as nothing to do; then it simply completed.
      expect(scan.status).toBe('DONE');
    }
  });

  it('ignores a second job with the same id while the first is kept, like BullMQ', async () => {
    const ops = t.app.get<DbQueue>(getQueueToken(Queues.OPS));
    await ops.add('noop', { n: 1 }, { jobId: 'same-id' });
    await ops.add('noop', { n: 2 }, { jobId: 'same-id' });
    const rows = await t.prisma.serverlessJob.findMany({ where: { queue: Queues.OPS, jobKey: 'same-id' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.data).toEqual({ n: 1 });
    const counts = await ops.getJobCounts('waiting', 'active', 'delayed', 'failed');
    expect(Object.keys(counts).sort()).toEqual(['active', 'delayed', 'failed', 'waiting']);
  });

  it('without an antivirus engine, an ID is a photo; a payment receipt may be a PDF', async () => {
    const u = await registerUser(t);
    const intent = (contentType: string, purpose = 'KYC_DOCUMENT') =>
      t.http
        .post('/api/v1/files/upload-intents')
        .set(bearer(u.accessToken))
        .send({ purpose, contentType, sizeBytes: 2048, sha256: 'a'.repeat(64) });
    const pdf = await intent('application/pdf').expect(400);
    expect(pdf.body.errors).toEqual([
      expect.objectContaining({ field: 'contentType', code: 'PDF_NOT_ACCEPTED' }),
    ]);
    await intent('image/jpeg').expect(201);
    await intent('application/pdf', 'ATTESTATION_EVIDENCE').expect(201);
    await intent('application/pdf', 'DISPUTE_EVIDENCE').expect(201);
  });
});
