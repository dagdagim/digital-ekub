import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { DocumentType } from '@prisma/client';
import { IsIn, IsInt, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import type { Request } from 'express';
import { AppError } from '../../../common/errors/app-error';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal, Public } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { UploadIntentResponse } from '../../files/api/files.controller';
import { ALLOWED_CONTENT_TYPES } from '../../files/domain/file-inspection';
import { HANDOFF_PHOTOS, KycHandoffService } from '../application/kyc-handoff.service';

const HOUR = 3600;
const KEY_HEADER = 'x-handoff-key';

export class KycHandoffResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['WAITING', 'CONNECTED', 'COMPLETED', 'EXPIRED', 'CANCELLED'] }) status!: string;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Photo type → file id',
  })
  files!: Record<string, string>;
  @ApiProperty({ type: [String], description: 'Photos still to take: ID_FRONT, ID_BACK, SELFIE…' })
  missing!: string[];
  @ApiProperty() expiresAt!: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) connectedAt!: Date | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) completedAt!: Date | null;
}

export class KycHandoffStartResponse extends KycHandoffResponse {
  @ApiProperty({ description: 'One-time code to put in the QR; shown once' })
  token!: string;
}

export class KycHandoffConnectResponse extends KycHandoffResponse {
  @ApiProperty({ description: `Send as the ${KEY_HEADER} header on the phone's later calls` })
  deviceKey!: string;
}

export class KycHandoffConnectDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{20,200}$/)
  token!: string;
}

export class KycHandoffUploadDto {
  @ApiProperty({ enum: HANDOFF_PHOTOS })
  @IsIn(HANDOFF_PHOTOS)
  type!: DocumentType;

  @ApiProperty({ enum: ALLOWED_CONTENT_TYPES })
  @IsIn(ALLOWED_CONTENT_TYPES)
  contentType!: string;

  @ApiProperty({ minimum: 1, maximum: 50 * 1024 * 1024 })
  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  sizeBytes!: number;

  @ApiProperty({ description: 'Lower-case hex SHA-256 of the file' })
  @Matches(/^[0-9a-fA-F]{64}$/)
  sha256!: string;
}

export class KycHandoffPhotoDto {
  @ApiProperty({ enum: HANDOFF_PHOTOS })
  @IsIn(HANDOFF_PHOTOS)
  type!: DocumentType;

  @ApiProperty()
  @IsUUID()
  fileId!: string;
}

function key(value: string | undefined): string {
  if (!value || value.length < 20 || value.length > 200) throw new AppError('NOT_FOUND');
  return value;
}

/**
 * Take the KYC photos on a phone while filling the form on a computer. The computer (signed in)
 * starts a handoff and shows its code as a QR; the phone (not signed in) connects with the code
 * and then proves itself with the device key it was given.
 */
@ApiTags('users')
@ApiBearerAuth()
@Controller('kyc/handoffs')
export class KycHandoffController {
  constructor(private readonly handoffs: KycHandoffService) {}

  @Post()
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'kyc-handoff-start', limit: 10, windowSeconds: HOUR, by: 'user' })
  @ApiOkResponse({ type: KycHandoffStartResponse })
  start(@CurrentPrincipal() principal: Principal, @Req() req: Request): Promise<KycHandoffStartResponse> {
    return this.handoffs.start(principal, clientInfo(req));
  }

  @Post('connect')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'kyc-handoff-connect-ip', limit: 20, windowSeconds: 900, by: 'ip' })
  @ApiOkResponse({ type: KycHandoffConnectResponse })
  connect(@Body() dto: KycHandoffConnectDto, @Req() req: Request): Promise<KycHandoffConnectResponse> {
    return this.handoffs.connect(dto.token, clientInfo(req));
  }

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: KycHandoffResponse })
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<KycHandoffResponse> {
    return this.handoffs.get(principal, id);
  }

  @Post(':id/cancel')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: KycHandoffResponse })
  cancel(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<KycHandoffResponse> {
    return this.handoffs.cancel(principal, id);
  }

  @Post(':id/upload-intents')
  @Public()
  @HttpCode(201)
  @ApiHeader({ name: KEY_HEADER, required: true })
  @RateLimit({ name: 'kyc-handoff-upload-ip', limit: 30, windowSeconds: HOUR, by: 'ip' })
  @ApiOkResponse({ type: UploadIntentResponse })
  uploadIntent(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers(KEY_HEADER) deviceKey: string | undefined,
    @Body() dto: KycHandoffUploadDto,
  ): Promise<UploadIntentResponse> {
    return this.handoffs.uploadIntent(id, key(deviceKey), dto);
  }

  @Post(':id/photos')
  @Public()
  @HttpCode(200)
  @ApiHeader({ name: KEY_HEADER, required: true })
  @RateLimit({ name: 'kyc-handoff-photo-ip', limit: 30, windowSeconds: HOUR, by: 'ip' })
  @ApiOkResponse({ type: KycHandoffResponse })
  addPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers(KEY_HEADER) deviceKey: string | undefined,
    @Body() dto: KycHandoffPhotoDto,
  ): Promise<KycHandoffResponse> {
    return this.handoffs.addPhoto(id, key(deviceKey), dto.type, dto.fileId);
  }

  @Post(':id/complete')
  @Public()
  @HttpCode(200)
  @ApiHeader({ name: KEY_HEADER, required: true })
  @RateLimit({ name: 'kyc-handoff-complete-ip', limit: 20, windowSeconds: HOUR, by: 'ip' })
  @ApiOkResponse({ type: KycHandoffResponse })
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers(KEY_HEADER) deviceKey: string | undefined,
  ): Promise<KycHandoffResponse> {
    return this.handoffs.complete(id, key(deviceKey));
  }
}
