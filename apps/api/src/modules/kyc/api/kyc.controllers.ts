import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import { KycReviewService } from '../application/kyc-review.service';
import { KycService } from '../application/kyc.service';
import {
  KycApproveDto,
  KycCaseResponse,
  KycDecisionDto,
  KycQueuePage,
  KycQueueQuery,
  LivenessCheckResponse,
  SubmitVerificationDto,
  VerificationResponse,
  VerificationStatusResponse,
  ViewUrlResponse,
} from './dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/verification')
export class VerificationController {
  constructor(private readonly kyc: KycService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: VerificationStatusResponse })
  status(@CurrentPrincipal() principal: Principal): Promise<VerificationStatusResponse> {
    return this.kyc.status(principal.userId);
  }

  @Post()
  @RequirePermission('kyc:submit_own')
  // Re-sending after a rejection is fine; a flood of attempts at the review queue is not.
  @RateLimit({ name: 'kyc-submit', limit: 5, windowSeconds: 86_400, by: 'user' })
  @Idempotent()
  @ApiCreatedResponse({ type: VerificationResponse })
  submit(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: SubmitVerificationDto,
    @Req() req: Request,
  ): Promise<VerificationResponse> {
    return this.kyc.submit(principal, dto, clientInfo(req));
  }

  /** Starts a live face check: the moves to show, chosen at random, and until when it counts. */
  @Post('liveness')
  @RequirePermission('kyc:submit_own')
  // Each attempt is a new check; a few dozen a day is plenty for a person, too few for a bot.
  @RateLimit({ name: 'kyc-liveness', limit: 30, windowSeconds: 86_400, by: 'user' })
  @ApiCreatedResponse({ type: LivenessCheckResponse })
  startLiveness(
    @CurrentPrincipal() principal: Principal,
    @Req() req: Request,
  ): Promise<LivenessCheckResponse> {
    return this.kyc.startLivenessCheck(principal, clientInfo(req));
  }
}

@ApiTags('admin-kyc')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/kyc')
export class AdminKycController {
  constructor(private readonly reviews: KycReviewService) {}

  @Get('queue')
  @RequirePermission('kyc:review')
  @ApiOkResponse({ type: KycQueuePage })
  queue(@Query() q: KycQueueQuery): Promise<KycQueuePage> {
    return this.reviews.queue({ status: q.status, limit: pageLimit(q), cursor: q.cursor });
  }

  @Get(':id')
  @RequirePermission('kyc:review')
  @ApiOkResponse({ type: KycCaseResponse })
  detail(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<KycCaseResponse> {
    return this.reviews.detail(principal.userId, id, clientInfo(req));
  }

  @Post(':id/claim')
  @RequirePermission('kyc:review')
  @HttpCode(204)
  @ApiNoContentResponse()
  async claim(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.reviews.claim(principal.userId, id, clientInfo(req));
  }

  @Get(':id/documents/:docId/view-url')
  @RequirePermission('kyc:view_documents')
  @ApiOkResponse({ type: ViewUrlResponse })
  viewUrl(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: Request,
  ): Promise<ViewUrlResponse> {
    return this.reviews.documentViewUrl(principal.userId, id, docId, clientInfo(req));
  }

  /** `kyc:decide` is flagged requiresStepUp: decisions need a fresh TOTP. */
  @Post(':id/approve')
  @RequirePermission('kyc:decide')
  @HttpCode(204)
  @ApiNoContentResponse()
  async approve(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KycApproveDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.reviews.decide(principal.userId, id, 'APPROVE', dto, clientInfo(req));
  }

  @Post(':id/reject')
  @RequirePermission('kyc:decide')
  @HttpCode(204)
  @ApiNoContentResponse()
  async reject(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KycDecisionDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.reviews.decide(principal.userId, id, 'REJECT', dto, clientInfo(req));
  }

  @Post(':id/request-info')
  @RequirePermission('kyc:decide')
  @HttpCode(204)
  @ApiNoContentResponse()
  async requestInfo(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KycDecisionDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.reviews.decide(principal.userId, id, 'REQUEST_INFO', dto, clientInfo(req));
  }
}

/**
 * Opens an encrypted ID photo or face scan. The link comes from `view-url` and works for one
 * minute, for the staff member it was issued to; the staff portal opens it through its proxy.
 */
@ApiTags('admin-kyc')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/kyc-files')
export class AdminKycFilesController {
  constructor(private readonly files: FilesService) {}

  @Get(':token')
  @RequirePermission('kyc:view_documents')
  @RateLimit({ name: 'kyc-file-open', limit: 120, windowSeconds: 3600, by: 'user' })
  @ApiProduces('image/jpeg', 'image/png', 'application/pdf')
  @ApiOkResponse({ description: 'The decrypted file' })
  async open(
    @CurrentPrincipal() principal: Principal,
    @Param('token') token: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.files.openSealed(principal.userId, token, clientInfo(req));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    return new StreamableFile(file.body, {
      type: file.contentType,
      disposition: `inline; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      length: file.body.length,
    });
  }
}
