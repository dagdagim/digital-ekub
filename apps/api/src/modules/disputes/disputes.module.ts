import { DynamicModule, Module } from '@nestjs/common';
import { AdminDisputesController, DisputesController } from './api/disputes.controllers';
import { DisputesService } from './application/disputes.service';

/** Disputes (docs/05 §11). The SLA escalation tick runs on the `ops` queue. */
@Module({})
export class DisputesModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: DisputesModule,
      global: true,
      controllers: http ? [DisputesController, ...(opts.admin ? [AdminDisputesController] : [])] : [],
      providers: [DisputesService],
      exports: [DisputesService],
    };
  }
}
