import { Processor } from '@nestjs/bullmq';
import { DynamicModule, Module } from '@nestjs/common';
import { Job } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import {
  AdminAuditLogsController,
  AdminConfigController,
  AdminReportsController,
  AdminUsersController,
} from './api/admin.controllers';
import { OrganizerController } from './api/organizer.controller';
import { AdminConfigService } from './application/admin-config.service';
import { AdminUsersService } from './application/admin-users.service';
import { AuditLogsService } from './application/audit-logs.service';
import { OrganizerService } from './application/organizer.service';
import { ReportsService } from './application/reports.service';
import { SystemSettings } from './application/system-settings';

const SERVICES = [AdminConfigService, AuditLogsService, OrganizerService, ReportsService, SystemSettings];

/** Back-office administration, runtime config, audit search, reports and the organizer dashboard. */
@Module({})
export class AdministrationModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: AdministrationModule,
      global: true,
      controllers: http
        ? [
            OrganizerController,
            ...(opts.admin
              ? [
                  AdminUsersController,
                  AdminConfigController,
                  AdminAuditLogsController,
                  AdminReportsController,
                ]
              : []),
          ]
        : [],
      // AdminUsersService revokes sessions (AuthModule), which only the API process has.
      providers: opts.admin ? [...SERVICES, AdminUsersService] : SERVICES,
      exports: SERVICES,
    };
  }
}

@Processor(Queues.REPORTS, { concurrency: 2 })
export class ReportsProcessor extends GracefulWorkerHost {
  constructor(private readonly reports: ReportsService) {
    super();
  }

  async process(job: Job<{ reportId: string }>): Promise<void> {
    await this.reports.generate(job.data.reportId);
  }
}

@Module({ providers: [ReportsProcessor] })
export class AdministrationWorkerModule {}
