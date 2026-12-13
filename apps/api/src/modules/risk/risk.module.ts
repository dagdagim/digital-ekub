import { DynamicModule, Module } from '@nestjs/common';
import { AdminRiskController } from './api/risk.controller';
import { RiskService } from './application/risk.service';

/** Risk events, rules and holds (docs/10 §6). The rules tick runs on the `ops` queue. */
@Module({})
export class RiskModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: RiskModule,
      global: true,
      controllers: http && opts.admin ? [AdminRiskController] : [],
      providers: [RiskService],
      exports: [RiskService],
    };
  }
}
