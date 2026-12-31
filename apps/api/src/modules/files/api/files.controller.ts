import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsInt, IsString, Matches, Max, Min } from 'class-validator';
import { AppError } from '../../../common/errors/app-error';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal, ProxyAllowed } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { CUSTOMER_UPLOAD_PURPOSES, CustomerUploadPurpose, FilesService } from '../application/files.service';
import { ALLOWED_CONTENT_TYPES } from '../domain/file-inspection';

export class UploadIntentDto {
  @ApiProperty({ enum: CUSTOMER_UPLOAD_PURPOSES })
  @IsIn(CUSTOMER_UPLOAD_PURPOSES)
  purpose!: CustomerUploadPurpose;

  @ApiProperty({ enum: ALLOWED_CONTENT_TYPES })
  @IsString()
  @IsIn(ALLOWED_CONTENT_TYPES)
  contentType!: string;

  @ApiProperty({ minimum: 1, maximum: 50 * 1024 * 1024 })
  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  sizeBytes!: number;

  @ApiProperty({ description: 'Lower-case hex SHA-256 of the file' })
  @IsString()
  @Matches(/^[0-9a-fA-F]{64}$/)
  sha256!: string;
}

export class UploadIntentResponse {
  @ApiProperty() fileId!: string;
  @ApiProperty() uploadUrl!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } }) uploadHeaders!: Record<
    string,
    string
  >;
  @ApiProperty() expiresAt!: Date;
}

export class FileResponse {
  @ApiProperty() id!: string;
  @ApiProperty() purpose!: string;
  @ApiProperty() contentType!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ enum: ['PENDING', 'CLEAN', 'REJECTED', 'FAILED'] }) scanStatus!: string;
  @ApiProperty({
    nullable: true,
    type: String,
    enum: [
      'TYPE_MISMATCH',
      'MALFORMED',
      'TRAILING_DATA',
      'ACTIVE_CONTENT',
      'EMBEDDED_CONTENT',
      'SIZE_MISMATCH',
      'HASH_MISMATCH',
      'TOO_LARGE',
      'MALWARE',
    ],
    description: 'Why a REJECTED file was refused; null otherwise',
  })
  rejectReason!: string | null;
  @ApiProperty() createdAt!: Date;
}

@ApiTags('files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload-intents')
  @ProxyAllowed()
  @Authenticated()
  @RateLimit({ name: 'upload-intent', limit: 20, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: UploadIntentResponse })
  intent(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: UploadIntentDto,
  ): Promise<UploadIntentResponse> {
    // A helper uploads payment proof for the member, never ID photos or signatures.
    if (principal.onBehalf && dto.purpose !== 'ATTESTATION_EVIDENCE') throw new AppError('PROXY_NOT_ALLOWED');
    return this.files.createUploadIntent(principal, dto);
  }

  @Post(':id/finalize')
  @ProxyAllowed()
  @Authenticated()
  @HttpCode(202)
  @ApiAcceptedResponse({ type: FileResponse })
  finalize(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FileResponse> {
    return this.files.finalize(principal, id);
  }

  @Get(':id')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: FileResponse })
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FileResponse> {
    return this.files.get(principal, id);
  }
}
