import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal, Public } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ViewUrlResponse } from '../../kyc/api/dto';
import { CertificatesService } from '../application/certificates.service';

export class CertificateTotals {
  @ApiProperty() ekubs!: number;
  @ApiProperty({ description: 'ETB' }) paid!: string;
  @ApiProperty({ description: 'ETB' }) received!: string;
}

export class SavingsCertificateResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'DE-7K2M9QXH4R' }) number!: string;
  @ApiProperty() issuedAt!: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) revokedAt!: Date | null;
  @ApiProperty({ description: 'SHA-256 of what the certificate states' }) fingerprint!: string;
  @ApiProperty({ description: 'The link in the QR code' }) verifyUrl!: string;
  @ApiProperty({ type: CertificateTotals }) totals!: CertificateTotals;
}

export class CertificateHolder {
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['FAYDA_VERIFIED', 'BASIC', 'PHONE_ONLY'] }) identity!: string;
}

export class CertificateTrust {
  @ApiProperty({ type: Number, nullable: true }) score!: number | null;
  @ApiProperty() level!: string;
  @ApiProperty() onTime!: number;
  @ApiProperty() late!: number;
  @ApiProperty() missed!: number;
}

export class CertificateEkub {
  @ApiProperty() name!: string;
  @ApiProperty() frequency!: string;
  @ApiProperty({ description: 'ETB per round' }) contribution!: string;
  @ApiProperty() status!: string;
  @ApiProperty() onTime!: number;
  @ApiProperty() late!: number;
  @ApiProperty() missed!: number;
  @ApiProperty({ description: 'ETB' }) paid!: string;
  @ApiProperty({ description: 'ETB' }) received!: string;
}

export class CertificateVerification {
  @ApiProperty() number!: string;
  @ApiProperty({ enum: ['VALID', 'REVOKED'] }) status!: 'VALID' | 'REVOKED';
  @ApiProperty() issuedAt!: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) revokedAt!: Date | null;
  @ApiProperty() fingerprint!: string;
  @ApiProperty({ type: CertificateHolder }) holder!: CertificateHolder;
  @ApiProperty({ type: CertificateTrust }) trust!: CertificateTrust;
  @ApiProperty({ type: [CertificateEkub] }) ekubs!: CertificateEkub[];
  @ApiProperty({ type: CertificateTotals }) totals!: CertificateTotals;
}

export class CertificateVerifyQuery {
  @ApiProperty({ description: 'The tag from the QR code link' })
  @IsString()
  @Matches(/^[0-9a-f]{16}$/)
  t!: string;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/savings-certificates')
export class SavingsCertificatesController {
  constructor(private readonly certificates: CertificatesService) {}

  @Post()
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'certificate-issue-user', limit: 5, windowSeconds: 86_400, by: 'user' })
  @ApiOkResponse({ type: SavingsCertificateResponse })
  issue(@CurrentPrincipal() p: Principal, @Req() req: Request): Promise<SavingsCertificateResponse> {
    return this.certificates.issue(p, clientInfo(req));
  }

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: [SavingsCertificateResponse] })
  mine(@CurrentPrincipal() p: Principal): Promise<SavingsCertificateResponse[]> {
    return this.certificates.mine(p);
  }

  @Get(':id/document-url')
  @Authenticated()
  @ApiOkResponse({ type: ViewUrlResponse })
  documentUrl(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<ViewUrlResponse> {
    return this.certificates.documentUrl(p, id, clientInfo(req));
  }

  @Post(':id/revoke')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: SavingsCertificateResponse })
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<SavingsCertificateResponse> {
    return this.certificates.revoke(p, id, clientInfo(req));
  }
}

/** Public check behind the certificate's QR code. */
@ApiTags('certificates')
@Controller('certificates')
export class CertificateVerificationController {
  constructor(private readonly certificates: CertificatesService) {}

  @Get(':number/verify')
  @Public()
  @RateLimit({ name: 'certificate-verify-ip', limit: 60, windowSeconds: 3600, by: 'ip' })
  @ApiOkResponse({ type: CertificateVerification })
  verify(
    @Param('number') number: string,
    @Query() q: CertificateVerifyQuery,
  ): Promise<CertificateVerification> {
    return this.certificates.verify(number.slice(0, 30).toUpperCase(), q.t);
  }
}
