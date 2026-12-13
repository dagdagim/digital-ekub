import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { KycReviewService } from '../application/kyc-review.service';
import { KycService } from '../application/kyc.service';
import {
  KycApproveDto,
  KycCaseResponse,
  KycDecisionDto,
  KycQueuePage,
  KycQueueQuery,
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
  @Idempotent()
  @ApiCreatedResponse({ type: VerificationResponse })
  submit(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: SubmitVerificationDto,
    @Req() req: Request,
  ): Promise<VerificationResponse> {
    return this.kyc.submit(principal, dto, clientInfo(req));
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
