import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR, DiscoveryModule } from '@nestjs/core';
import { ServerlessJobRunner } from './serverless-job-runner';
import { ServerlessJobsController } from './serverless-jobs.controller';
import { ServerlessKickInterceptor } from './serverless-kick.interceptor';

/** DEPLOY_TARGET=vercel: runs background jobs inside the API functions (see ServerlessJobRunner). */
@Module({
  imports: [DiscoveryModule],
  controllers: [ServerlessJobsController],
  providers: [ServerlessJobRunner, { provide: APP_INTERCEPTOR, useClass: ServerlessKickInterceptor }],
  exports: [ServerlessJobRunner],
})
export class ServerlessJobsModule {}
