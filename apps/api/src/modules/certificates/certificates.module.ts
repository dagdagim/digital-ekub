import { Module } from '@nestjs/common';
import {
  CertificateVerificationController,
  SavingsCertificatesController,
} from './api/certificates.controllers';
import { CertificatesService } from './application/certificates.service';

/** Savings history certificates (PDF with a QR code) and their public check. API only. */
@Module({
  controllers: [SavingsCertificatesController, CertificateVerificationController],
  providers: [CertificatesService],
})
export class CertificatesModule {}
