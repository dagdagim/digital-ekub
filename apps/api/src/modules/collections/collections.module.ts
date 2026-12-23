import { DynamicModule, Module } from '@nestjs/common';
import { AdminCollectionsController } from './api/collections.controllers';
import { CompanyAccountsService } from './application/company-accounts.service';
import { DepositsService } from './application/deposits.service';

const SERVICES = [CompanyAccountsService, DepositsService];

/**
 * Money that reaches the company by hand (no payment API yet): the company's receiving accounts
 * (maker-checker) and the staff queue that approves or rejects each transfer.
 */
@Module({})
export class CollectionsModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: CollectionsModule,
      global: true,
      controllers: http && opts.admin ? [AdminCollectionsController] : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}
