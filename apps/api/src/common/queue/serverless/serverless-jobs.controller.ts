import { Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '../../../config/config.service';
import { Public } from '../../../modules/auth/api/decorators';
import { AppError } from '../../errors/app-error';
import { RateLimit } from '../../rate-limit/rate-limit';
import { RunSummary, ServerlessJobRunner } from './serverless-job-runner';

/** Leaves headroom under the 300 s function limit for the response and a slow last job. */
export const TICK_BUDGET_MS = 240_000;

/**
 * Called on a schedule (Upstash QStash every 15 minutes; Vercel Cron daily as a backstop, which
 * sends GET with `Authorization: Bearer $CRON_SECRET`). Only registered when DEPLOY_TARGET=vercel.
 */
@ApiExcludeController()
@Controller('internal/jobs')
@RateLimit({ name: 'jobs-run-ip', limit: 30, windowSeconds: 300, by: 'ip' })
export class ServerlessJobsController {
  /** `Bearer <secret>` for each configured secret: QStash sends JOBS_RUN_SECRET, Vercel Cron CRON_SECRET. */
  private readonly accepted: Buffer[];

  constructor(
    private readonly runner: ServerlessJobRunner,
    config: AppConfigService,
  ) {
    this.accepted = [config.get('JOBS_RUN_SECRET'), config.get('CRON_SECRET')]
      .filter((s): s is string => typeof s === 'string' && s.length >= 32)
      .map((s) => Buffer.from(`Bearer ${s}`));
  }

  @Public()
  @Get('run')
  runGet(@Headers('authorization') auth?: string): Promise<RunSummary> {
    return this.run(auth);
  }

  @Public()
  @Post('run')
  @HttpCode(200)
  runPost(@Headers('authorization') auth?: string): Promise<RunSummary> {
    return this.run(auth);
  }

  private run(auth: string | undefined): Promise<RunSummary> {
    const given = Buffer.from(auth ?? '');
    // Every candidate is compared (no early exit), each in constant time.
    let ok = false;
    for (const secret of this.accepted) {
      if (given.length === secret.length && timingSafeEqual(given, secret)) ok = true;
    }
    if (!ok) throw new AppError('UNAUTHENTICATED');
    return this.runner.tick(TICK_BUDGET_MS);
  }
}
