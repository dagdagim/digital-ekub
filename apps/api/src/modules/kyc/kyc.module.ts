import { DynamicModule, Module } from '@nestjs/common';
import { AdminKycController, VerificationController } from './api/kyc.controllers';
import { KycReviewService } from './application/kyc-review.service';
import { KycService } from './application/kyc.service';

/** Identity verification: customer submission and manual staff review. */
@Module({})
export class KycModule {
  static register(opts: { admin: boolean }): DynamicModule {
    return {
      module: KycModule,
      controllers: opts.admin ? [VerificationController, AdminKycController] : [VerificationController],
      providers: [KycService, KycReviewService],
    };
  }
}
