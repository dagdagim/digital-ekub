import './telemetry';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { loadConfig } from './config/config.service';
import { WorkerModule } from './worker.module';

/** Worker process: BullMQ consumers + outbox relay, no HTTP listener. */
async function bootstrap(): Promise<void> {
  const config = loadConfig();
  if (config.DEPLOY_TARGET === 'vercel') {
    // Jobs run inside the API functions there (ServerlessJobRunner); a worker would find no queues.
    throw new Error('The worker process is not used when DEPLOY_TARGET=vercel');
  }
  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
}

void bootstrap();
