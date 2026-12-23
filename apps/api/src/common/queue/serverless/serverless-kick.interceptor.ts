import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, finalize } from 'rxjs';
import { ServerlessJobRunner } from './serverless-job-runner';

const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * DEPLOY_TARGET=vercel: after every changing request, run the jobs it caused while the function
 * and the database are still awake, so notifications and OTP SMS go out within seconds.
 */
@Injectable()
export class ServerlessKickInterceptor implements NestInterceptor {
  constructor(private readonly runner: ServerlessJobRunner) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http' || READ_ONLY.has(ctx.switchToHttp().getRequest<Request>().method)) {
      return next.handle();
    }
    return next.handle().pipe(finalize(() => this.runner.kickInBackground()));
  }
}
