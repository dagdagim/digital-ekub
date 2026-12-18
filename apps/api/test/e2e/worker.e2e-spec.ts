/**
 * The worker process boots on its own module graph (no HTTP, no AuthModule). The other suites
 * run the queue consumers inside the API app, so only this test proves `node dist/worker.js`
 * can start: a provider that needs an API-only dependency fails here, not in production.
 */
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { OutboxRelayProcessor } from '../../src/common/outbox/outbox-relay.processor';
import { loadConfig } from '../../src/config/config.service';
import { ReportsProcessor } from '../../src/modules/administration/administration.module';
import { WorkerModule } from '../../src/worker.module';

let worker: INestApplicationContext | undefined;

afterAll(async () => {
  await worker?.close();
});

it('the worker process starts with every queue consumer', async () => {
  worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(loadConfig(process.env)), {
    logger: false,
    abortOnError: false,
  });
  await worker.init();
  expect(worker.get(OutboxRelayProcessor)).toBeDefined();
  expect(worker.get(ReportsProcessor)).toBeDefined();
});
