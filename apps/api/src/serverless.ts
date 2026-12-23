import './telemetry';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap/configure-app';
import { loadConfig } from './config/config.service';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let ready: Promise<Handler> | null = null;

async function create(): Promise<Handler> {
  const config = loadConfig();
  if (config.DEPLOY_TARGET !== 'vercel') throw new Error('serverless entry requires DEPLOY_TARGET=vercel');
  const app = await NestFactory.create(AppModule.forRoot({ config }), { bufferLogs: true, rawBody: true });
  configureApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

/**
 * Vercel function entry (api/index.js). The Nest application is built once per function
 * instance and reused by every request that instance serves; no port is opened.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  ready ??= create().catch((err: unknown) => {
    ready = null; // a failed cold start must not poison the instance
    throw err;
  });
  const server = await ready;
  server(req, res);
}
