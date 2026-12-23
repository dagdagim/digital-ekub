import { DynamicModule, Module } from '@nestjs/common';
import { KycHandoffController } from './api/kyc-handoff.controllers';
import { AdminKycController, AdminKycFilesController, VerificationController } from './api/kyc.controllers';
import { KycHandoffService } from './application/kyc-handoff.service';
import { KycReviewService } from './application/kyc-review.service';
import { KycService } from './application/kyc.service';

/** Identity verification: customer submission and manual staff review. */
@Module({})
export class KycModule {
  static register(opts: { admin: boolean }): DynamicModule {
    return {
      module: KycModule,
      controllers: opts.admin
        ? [VerificationController, KycHandoffController, AdminKycController, AdminKycFilesController]
        : [VerificationController, KycHandoffController],
      providers: [KycService, KycReviewService, KycHandoffService],
    };
  }
}
