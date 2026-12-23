import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { PayoutRequestStatus } from '@prisma/client';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import {
  AdminApi,
  Authenticated,
  CurrentPrincipal,
  ProxyAllowed,
  RequirePermission,
} from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { PayoutsService } from '../application/payouts.service';

const METHODS = ['CASH', 'MOBILE_MONEY_P2P', 'BANK_TRANSFER', 'OTHER'] as const;
const REQUEST_STATUSES = [
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'EXECUTING',
  'COMPLETED',
  'FAILED',
];
const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;

// ---------------------------------------------------------------- requests

export class DeclarationDto {
  @ApiProperty({ enum: METHODS })
  @IsIn(METHODS)
  method!: (typeof METHODS)[number];

  @ApiProperty({ type: Date })
  @Type(() => Date)
  @IsDate()
  handedOverAt!: Date;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreatePayoutDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  roundId!: string;

  @ApiPropertyOptional({
    type: DeclarationDto,
    description: 'TRACKING (organizer collects): how the pool was handed over',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeclarationDto)
  declaration?: DeclarationDto;
}

export class ConfirmReceiptDto {
  @ApiProperty({ enum: ['CONFIRM', 'DENY'] })
  @IsIn(['CONFIRM', 'DENY'])
  decision!: 'CONFIRM' | 'DENY';

  @ApiPropertyOptional({ example: '3000.00' })
  @IsOptional()
  @Matches(/^\d{1,13}\.\d{2}$/)
  receivedAmount?: string;

  @ApiPropertyOptional({ type: Date })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  receivedAt?: Date;

  @ApiPropertyOptional({ enum: METHODS })
  @IsOptional()
  @IsIn(METHODS)
  method?: (typeof METHODS)[number];

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ApproveDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class RejectDto {
  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  note!: string;
}

export class AdminPayoutsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: REQUEST_STATUSES })
  @IsOptional()
  @IsIn(REQUEST_STATUSES)
  status?: PayoutRequestStatus;
}

// ---------------------------------------------------------------- responses

export class PayoutEligibilityCheckResponse {
  @ApiProperty() code!: string;
  @ApiProperty() passed!: boolean;
  @ApiProperty() detail!: string;
}

export class RecipientRef {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
}

export class PayoutEligibilityResponse {
  @ApiProperty() roundId!: string;
  @ApiProperty() eligible!: boolean;
  @ApiProperty({ nullable: true, type: RecipientRef }) recipient!: RecipientRef | null;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ type: [PayoutEligibilityCheckResponse] }) checks!: PayoutEligibilityCheckResponse[];
  @ApiProperty() evaluatedAt!: Date;
}

export class PayoutAttemptResponse {
  @ApiProperty() id!: string;
  @ApiProperty() attemptNumber!: number;
  @ApiProperty({
    enum: [
      'QUEUED',
      'SUBMITTED',
      'AWAITING_RECIPIENT_CONFIRMATION',
      'CONFIRMED',
      'FAILED',
      'REVERSED',
      'NEEDS_REVIEW',
    ],
  })
  status!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ nullable: true, type: String }) paymentReference!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerReferenceMasked!: string | null;
  @ApiProperty({ nullable: true, type: Date }) submittedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) failedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) failureCode!: string | null;
  @ApiProperty({ nullable: true, type: Date }) recipientConfirmedAt!: Date | null;
}

export class CustomerApprovalResponse {
  @ApiProperty({ enum: ['FINANCE_APPROVER'] }) role!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) decision!: string;
  @ApiProperty() createdAt!: Date;
}

export class PayoutRequestResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() roundId!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ type: RecipientRef }) recipient!: RecipientRef;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ enum: REQUEST_STATUSES }) status!: string;
  @ApiProperty() requiredApprovals!: number;
  @ApiProperty({ type: Object }) eligibilitySnapshot!: unknown;
  @ApiProperty({ nullable: true, type: String }) decisionNote!: string | null;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: [PayoutAttemptResponse] }) attempts!: PayoutAttemptResponse[];
  @ApiProperty({ type: [CustomerApprovalResponse] }) approvals!: CustomerApprovalResponse[];
  @ApiProperty({ type: [String], enum: ['CONFIRM_RECEIPT', 'CANCEL'] }) allowedActions!: string[];
}

export class StaffApprovalResponse {
  @ApiProperty() approverId!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) decision!: string;
  @ApiProperty({ nullable: true, type: String }) note!: string | null;
  @ApiProperty() stepUpVerified!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class AdminPayoutResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() roundId!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ type: RecipientRef }) recipient!: RecipientRef;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ enum: REQUEST_STATUSES }) status!: string;
  @ApiProperty() requiredApprovals!: number;
  @ApiProperty({ type: Object }) eligibilitySnapshot!: unknown;
  @ApiProperty({ nullable: true, type: String }) decisionNote!: string | null;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: [PayoutAttemptResponse] }) attempts!: PayoutAttemptResponse[];
  @ApiProperty() requestedById!: string;
  @ApiProperty({ type: [StaffApprovalResponse] }) approvals!: StaffApprovalResponse[];
}

export class AdminPayoutPage {
  @ApiProperty({ type: [AdminPayoutResponse] }) data!: AdminPayoutResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

// ---------------------------------------------------------------- controllers

@ApiTags('payouts')
@ApiBearerAuth()
@Controller()
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('rounds/:id/payout-eligibility')
  @Authenticated()
  @ApiOkResponse({ type: PayoutEligibilityResponse })
  eligibility(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PayoutEligibilityResponse> {
    return as(this.payouts.eligibilityFor(p, id));
  }

  @Post('payouts')
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'payout-request', limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: PayoutRequestResponse })
  create(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreatePayoutDto,
    @Req() req: Request,
  ): Promise<PayoutRequestResponse> {
    return as(this.payouts.request(p, dto, clientInfo(req)));
  }

  @Get('payouts/:id')
  @Authenticated()
  @ApiOkResponse({ type: PayoutRequestResponse })
  get(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PayoutRequestResponse> {
    return as(this.payouts.get(p, id));
  }

  @Post('payouts/:id/cancel')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: PayoutRequestResponse })
  cancel(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<PayoutRequestResponse> {
    return as(this.payouts.cancel(p, id, clientInfo(req)));
  }

  /** TRACKING: the recipient confirms or denies receiving the pool (step-up). */
  @Post('payouts/:id/confirm-receipt')
  @RequirePermission('payout:confirm_receipt')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: PayoutRequestResponse })
  confirmReceipt(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmReceiptDto,
    @Req() req: Request,
  ): Promise<PayoutRequestResponse> {
    return as(this.payouts.confirmReceipt(p, id, dto, clientInfo(req)));
  }

  @Get('ekubs/:id/payouts')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: [PayoutRequestResponse] })
  listForGroup(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PayoutRequestResponse[]> {
    return as(this.payouts.listForGroup(p, id));
  }
}

@ApiTags('admin-payouts')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get()
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: AdminPayoutPage })
  list(@Query() q: AdminPayoutsQuery): Promise<AdminPayoutPage> {
    return as(this.payouts.adminList({ status: q.status, limit: pageLimit(q), cursor: q.cursor }));
  }

  @Get(':id')
  @RequirePermission('payouts:read')
  @ApiOkResponse({ type: AdminPayoutResponse })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminPayoutResponse> {
    return as(this.payouts.adminGet(id));
  }

  /** Checker approval; the final approval enqueues execution and never marks anything paid. */
  @Post(':id/approve')
  @RequirePermission('payouts:approve')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: AdminPayoutResponse })
  approve(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveDto,
    @Req() req: Request,
  ): Promise<AdminPayoutResponse> {
    return as(this.payouts.approve(p, id, dto.note, clientInfo(req)));
  }

  @Post(':id/reject')
  @RequirePermission('payouts:approve')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminPayoutResponse })
  reject(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDto,
    @Req() req: Request,
  ): Promise<AdminPayoutResponse> {
    return as(this.payouts.reject(p, id, dto.note, clientInfo(req)));
  }

  @Post(':id/retry')
  @RequirePermission('payouts:execute')
  @Idempotent()
  @HttpCode(201)
  @ApiCreatedResponse({ type: AdminPayoutResponse })
  retry(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<AdminPayoutResponse> {
    return as(this.payouts.retry(p, id, clientInfo(req)));
  }
}
