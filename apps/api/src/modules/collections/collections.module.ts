import { DynamicModule, Module } from '@nestjs/common';
import { AdminCollectionsController } from './api/collections.controllers';
import { AdminCompanyPayoutsController } from './api/company-payouts.controllers';
import { AdminManualPaymentsController, ManualPaymentsController } from './api/manual-payments.controllers';
import { CompanyPayoutsService } from './application/company-payouts.service';
import { EarningsService } from './application/earnings.service';
import { CompanyAccountsService } from './application/company-accounts.service';
import { DepositsService } from './application/deposits.service';
import { GuaranteeService } from './application/guarantee.service';
import { ManualPaymentsService } from './application/manual-payments.service';

const SERVICES = [
  CompanyAccountsService,
  DepositsService,
  CompanyPayoutsService,
  EarningsService,
  ManualPaymentsService,
  GuaranteeService,
];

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
      controllers: http
        ? [
            ManualPaymentsController,
            ...(opts.admin
              ? [AdminCollectionsController, AdminCompanyPayoutsController, AdminManualPaymentsController]
              : []),
          ]
        : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}
