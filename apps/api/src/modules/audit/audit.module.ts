import { DynamicModule, Global, Module } from '@nestjs/common';
import { AdminAuditController } from './admin-audit.controller';
import { AuditService } from './audit.service';

@Global()
@Module({})
export class AuditModule {
  static register(opts: { admin: boolean }): DynamicModule {
    return {
      module: AuditModule,
      providers: [AuditService],
      controllers: opts.admin ? [AdminAuditController] : [],
      exports: [AuditService],
    };
  }
}
