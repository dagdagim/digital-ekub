import { ServerlessJobsController } from './serverless-jobs.controller';

const QSTASH = 'q'.repeat(40);
const CRON = 'c'.repeat(40);

function controller(env: Record<string, string | undefined>) {
  const runner = { tick: jest.fn().mockResolvedValue({ ran: 0 }) };
  const config = { get: (k: string) => env[k] };
  return { c: new ServerlessJobsController(runner as never, config as never), runner };
}

describe('ServerlessJobsController', () => {
  it('runs for the QStash secret and for Vercel Cron’s own secret', async () => {
    const { c, runner } = controller({ JOBS_RUN_SECRET: QSTASH, CRON_SECRET: CRON });
    await c.runPost(`Bearer ${QSTASH}`);
    await c.runGet(`Bearer ${CRON}`);
    expect(runner.tick).toHaveBeenCalledTimes(2);
  });

  it('refuses a wrong, missing or bare bearer, and everything when no secret is set', async () => {
    const { c, runner } = controller({ JOBS_RUN_SECRET: QSTASH });
    await expect((async () => c.runPost('Bearer wrong'))()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect((async () => c.runPost(undefined))()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect((async () => c.runGet(`Bearer ${CRON}`))()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    const none = controller({});
    await expect((async () => none.c.runPost('Bearer '))()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(runner.tick).not.toHaveBeenCalled();
    expect(none.runner.tick).not.toHaveBeenCalled();
  });
});
