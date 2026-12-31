import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { AdminApi, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { CompanyPayoutsService } from '../application/company-payouts.service';
import { EarningsService } from '../application/earnings.service';
import { GuaranteeService } from '../application/guarantee.service';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;
const PROVIDER = /^(TELEBIRR|MPESA_ET|CBE_BIRR|BANK:[A-Z0-9_]{2,20})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------- DTOs

export class PreparePayoutDto {
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class MarkPayoutSentDto {
  @ApiProperty({ example: 'TELEBIRR', description: 'How the money was sent' })
  @Matches(PROVIDER)
  providerCode!: string;
  @ApiPropertyOptional({ maxLength: 100, description: 'The transfer’s transaction ID' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Screenshot of the transfer' })
  @IsOptional()
  @IsUUID()
  evidenceFileId?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class CancelPayoutDto {
  @ApiProperty({ minLength: 3, maxLength: 500 }) @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class EarningsQuery {
  @ApiPropertyOptional({ enum: ['day', 'week', 'month'], description: 'Empty: by day.' })
  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  period?: 'day' | 'week' | 'month';
  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'First day. Empty: 30 days by day, 12 weeks by week, a year by month.',
  })
  @IsOptional()
  @Matches(DATE)
  from?: string;
  @ApiPropertyOptional({ example: '2026-12-31', description: 'Last day. Empty: today.' })
  @IsOptional()
  @Matches(DATE)
  to?: string;
}

export class PayoutBreakdownResponse {
  @ApiProperty({ type: MoneyResponse }) contributions!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) lateFees!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'Everything collected for the round' })
  gross!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) serviceFee!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'Trusted-payer reward' })
  serviceFeeDiscount!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) lateFeeShare!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) guaranteeFund!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'What the recipient receives' }) net!: MoneyResponse;
}

export class CompanyPayoutRecipient {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
}

export class CompanyPayoutGroup {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class CompanyPayoutQueueItem {
  @ApiProperty() roundId!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ type: CompanyPayoutGroup }) group!: CompanyPayoutGroup;
  @ApiProperty({ type: CompanyPayoutRecipient, nullable: true }) recipient!: CompanyPayoutRecipient | null;
  @ApiProperty() scheduledPayoutAt!: Date;
  @ApiProperty() unpaidMembers!: number;
  @ApiProperty({
    enum: ['COLLECTING', 'READY', 'AWAITING_SECOND_APPROVAL', 'READY_TO_SEND', 'AWAITING_RECIPIENT'],
  })
  stage!: string;
  @ApiProperty({ nullable: true, type: String }) payoutRequestId!: string | null;
  @ApiProperty({ type: PayoutBreakdownResponse, nullable: true }) breakdown!: PayoutBreakdownResponse | null;
}

export class PayoutDestinationMasked {
  @ApiProperty() providerCode!: string;
  @ApiProperty() accountMasked!: string;
  @ApiProperty() accountName!: string;
}

export class CompanyPayoutPreview {
  @ApiProperty() roundId!: string;
  @ApiProperty() eligible!: boolean;
  @ApiProperty({ type: [String] }) failedChecks!: string[];
  @ApiProperty({ enum: ['NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'LOW'] }) trustLevel!: string;
  @ApiProperty({ type: PayoutBreakdownResponse }) breakdown!: PayoutBreakdownResponse;
  @ApiProperty() needsSecondApproval!: boolean;
  @ApiProperty({ type: PayoutDestinationMasked, nullable: true })
  destination!: PayoutDestinationMasked | null;
}

export class PayoutDestination {
  @ApiProperty() providerCode!: string;
  @ApiProperty({ description: 'Full wallet or account number (audited view)' }) accountNumber!: string;
  @ApiProperty() accountName!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
}

export class SecondApproval {
  @ApiProperty() approvalId!: string;
  @ApiProperty() status!: string;
}

export class CompanyPayoutTransfer {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty({ nullable: true, type: Date }) submittedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) recipientConfirmedAt!: Date | null;
}

export class CompanyPayoutResponse {
  @ApiProperty() id!: string;
  @ApiProperty() roundId!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ type: PayoutBreakdownResponse, nullable: true }) breakdown!: PayoutBreakdownResponse | null;
  @ApiProperty({ nullable: true, type: String }) trustLevel!: string | null;
  @ApiProperty({ type: SecondApproval, nullable: true }) secondApproval!: SecondApproval | null;
  @ApiProperty({ type: CompanyPayoutTransfer, nullable: true }) payout!: CompanyPayoutTransfer | null;
  @ApiProperty() createdAt!: Date;
}

export class EarningsBySource {
  @ApiProperty({ type: MoneyResponse }) SERVICE_FEES!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) SUBSCRIPTIONS!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) LATE_FEE_SHARE!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) FEATURED_LISTINGS!: MoneyResponse;
}

export class EarningsBucket {
  @ApiProperty({ description: 'First day of the day, week or month' }) start!: string;
  @ApiProperty({ type: MoneyResponse }) total!: MoneyResponse;
  @ApiProperty({ type: EarningsBySource }) bySource!: EarningsBySource;
  @ApiProperty({ type: MoneyResponse, description: 'Set aside for members, not revenue' })
  guaranteeFundIn!: MoneyResponse;
}

export class EarningsReport {
  @ApiProperty({ enum: ['day', 'week', 'month'] }) period!: string;
  @ApiProperty() from!: string;
  @ApiProperty() to!: string;
  @ApiProperty({ type: MoneyResponse }) total!: MoneyResponse;
  @ApiProperty({ type: EarningsBySource }) bySource!: EarningsBySource;
  @ApiProperty({ type: MoneyResponse }) guaranteeFundIn!: MoneyResponse;
  @ApiProperty({ type: [EarningsBucket] }) series!: EarningsBucket[];
}

// ---------------------------------------------------------------- controller

// ---------------------------------------------------------------- guarantee fund

export class RequestCoverDto {
  @ApiProperty({ format: 'uuid', description: 'The missed contribution (obligation) to pay from the fund' })
  @IsUUID()
  obligationId!: string;
  @ApiProperty({ minLength: 5, maxLength: 1000, description: 'Why; the second admin reads it' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class GuaranteeCoverResponse {
  @ApiProperty() id!: string;
  @ApiProperty() obligationId!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() roundId!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ enum: ['PENDING_APPROVAL', 'EXECUTED', 'REJECTED'] }) status!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ nullable: true, type: String }) approvalRequestId!: string | null;
  @ApiProperty() requestedById!: string;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class GuaranteeFundOverview {
  @ApiProperty({ type: MoneyResponse }) balance!: MoneyResponse;
  @ApiProperty({ type: [GuaranteeCoverResponse] }) covers!: GuaranteeCoverResponse[];
}

@ApiTags('admin-collections')
@ApiBearerAuth()
@AdminApi()
@Controller('admin')
export class AdminCompanyPayoutsController {
  constructor(
    private readonly payouts: CompanyPayoutsService,
    private readonly earnings: EarningsService,
    private readonly guarantee: GuaranteeService,
  ) {}

  @Get('company-payouts')
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: [CompanyPayoutQueueItem] })
  queue(): Promise<CompanyPayoutQueueItem[]> {
    return as(this.payouts.queue());
  }

  @Get('company-payouts/rounds/:roundId/preview')
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: CompanyPayoutPreview })
  preview(@Param('roundId', ParseUUIDPipe) roundId: string): Promise<CompanyPayoutPreview> {
    return as(this.payouts.preview(roundId));
  }

  /** Prepares the round's payout; above the threshold a second admin must approve it. */
  @Post('company-payouts/rounds/:roundId')
  @Idempotent()
  @RequirePermission('payouts:execute')
  @ApiCreatedResponse({ type: CompanyPayoutResponse })
  prepare(
    @CurrentPrincipal() p: Principal,
    @Param('roundId', ParseUUIDPipe) roundId: string,
    @Body() dto: PreparePayoutDto,
    @Req() req: Request,
  ): Promise<CompanyPayoutResponse> {
    return as(this.payouts.prepare(p, roundId, dto, clientInfo(req)));
  }

  @Get('company-payouts/:id')
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: CompanyPayoutResponse })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<CompanyPayoutResponse> {
    return as(this.payouts.view(id));
  }

  /** Where to send the money (full number). Only once cleared to send; every view is audited. */
  @Get('company-payouts/:id/destination')
  @RequirePermission('payouts:execute')
  @ApiOkResponse({ type: PayoutDestination })
  destination(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<PayoutDestination> {
    return as(this.payouts.destination(p, id, clientInfo(req)));
  }

  /** Records the transfer staff made; the recipient is then asked to confirm receipt. */
  @Post('company-payouts/:id/sent')
  @Idempotent()
  @RequirePermission('payouts:execute')
  @HttpCode(200)
  @ApiOkResponse({ type: CompanyPayoutResponse })
  sent(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPayoutSentDto,
    @Req() req: Request,
  ): Promise<CompanyPayoutResponse> {
    return as(this.payouts.markSent(p, id, dto, clientInfo(req)));
  }

  @Post('company-payouts/:id/cancel')
  @Idempotent()
  @RequirePermission('payouts:execute')
  @HttpCode(200)
  @ApiOkResponse({ type: CompanyPayoutResponse })
  cancel(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelPayoutDto,
    @Req() req: Request,
  ): Promise<CompanyPayoutResponse> {
    return as(this.payouts.cancel(p, id, dto.reason, clientInfo(req)));
  }

  @Get('earnings')
  @RequirePermission('revenue:read')
  @ApiOkResponse({ type: EarningsReport })
  report(@Query() q: EarningsQuery): Promise<EarningsReport> {
    return as(this.earnings.report(q));
  }

  @Get('guarantee-fund')
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: GuaranteeFundOverview })
  guaranteeFund(): Promise<GuaranteeFundOverview> {
    return as(this.guarantee.overview());
  }

  /** Ask to pay a missed contribution from the guarantee fund; a second admin approves. */
  @Post('guarantee-covers')
  @Idempotent()
  @RequirePermission('payouts:execute')
  @ApiCreatedResponse({ type: GuaranteeCoverResponse })
  requestCover(
    @CurrentPrincipal() p: Principal,
    @Body() dto: RequestCoverDto,
    @Req() req: Request,
  ): Promise<GuaranteeCoverResponse> {
    return as(this.guarantee.request(p, dto.obligationId, dto.reason, clientInfo(req)));
  }
}
