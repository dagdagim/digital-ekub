import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsUUID, Matches } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { ChallengeResponse } from '../../auth/api/dto';
import { Authenticated, CurrentPrincipal } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ViewUrlResponse } from '../../kyc/api/dto';
import { SignaturesService } from '../application/signatures.service';

export class SignAgreementDto {
  @ApiProperty({ description: 'The agreement fingerprint the member read' })
  @Matches(/^[0-9a-f]{64}$/)
  agreementHash!: string;

  @ApiProperty({ description: 'The drawn signature, uploaded with purpose SIGNATURE (PNG)' })
  @IsUUID()
  signatureFileId!: string;

  @ApiProperty()
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ description: 'The 6-digit code sent by SMS' })
  @Matches(/^\d{6}$/)
  code!: string;
}

export class AgreementSignatureResponse {
  @ApiProperty() id!: string;
  @ApiProperty() membershipId!: string;
  @ApiProperty() signerName!: string;
  @ApiProperty() agreementHash!: string;
  @ApiProperty() signedAt!: Date;
  @ApiProperty() otpVerifiedAt!: Date;
  @ApiProperty({ description: 'INTERNAL, or the e-signature provider that sealed it' }) provider!: string;
  @ApiProperty({ description: 'The signed PDF has been made' }) documentReady!: boolean;
  @ApiProperty({ description: 'The signed copy shows the signer’s verified face photo' }) facePhoto!: boolean;
}

/** Sign the Ekub agreement: draw, confirm with an SMS code, get a signed PDF. */
@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('ekubs/:id')
export class SignaturesController {
  constructor(private readonly signatures: SignaturesService) {}

  @Post('members/me/signature-code')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'signature-code-user', limit: 5, windowSeconds: 900, by: 'user' })
  @ApiOkResponse({ type: ChallengeResponse })
  sendCode(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<ChallengeResponse> {
    return this.signatures.sendCode(p, id, clientInfo(req));
  }

  @Post('members/me/sign')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @RateLimit({ name: 'sign-agreement-user', limit: 10, windowSeconds: 900, by: 'user' })
  @ApiOkResponse({ type: AgreementSignatureResponse })
  sign(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SignAgreementDto,
    @Req() req: Request,
  ): Promise<AgreementSignatureResponse> {
    return this.signatures.sign(p, id, dto, clientInfo(req));
  }

  @Get('signatures')
  @Authenticated()
  @ApiOkResponse({ type: [AgreementSignatureResponse] })
  list(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AgreementSignatureResponse[]> {
    return this.signatures.list(p, id);
  }

  @Get('signatures/:signatureId/document-url')
  @Authenticated()
  @ApiOkResponse({ type: ViewUrlResponse })
  documentUrl(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('signatureId', ParseUUIDPipe) signatureId: string,
    @Req() req: Request,
  ): Promise<ViewUrlResponse> {
    return this.signatures.documentUrl(p, id, signatureId, clientInfo(req));
  }
}
