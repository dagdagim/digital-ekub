import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { AppError } from '../../../common/errors/app-error';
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
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, pageLimit } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { FileUrlResponse, ReceivingAccountResponse } from '../../contributions/api/contributions.controllers';
import { FeeDisclosure, MoneyResponse } from '../../ekub/api/dto';
import { ReceivingAccounts } from '../../ekub/application/receiving-accounts';
import { InvoiceResponse, SubscriptionResponse } from '../../finance/api/finance.controllers';
import { SubscriptionsService } from '../../finance/application/subscriptions.service';
import { TrustResponse } from '../../users/api/dto';
import { MAX_FEATURED_DAYS, ManualPaymentsService } from '../application/manual-payments.service';
import { DepositDecisionDto, DepositsQuery } from './collections.controllers';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;
const PURPOSES = ['SUBSCRIPTION_INVOICE', 'FEATURED_LISTING'] as const;

// ---------------------------------------------------------------- requests

export class RequestFeaturedDto {
  @ApiProperty({ minimum: 1, maximum: MAX_FEATURED_DAYS, description: 'How many days to show it first' })
  @IsInt()
  @Min(1)
  @Max(MAX_FEATURED_DAYS)
  days!: number;
}

export class SubscribeByTransferDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() planId!: string;
}

export class ReportTransferDto {
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES) purpose!: (typeof PURPOSES)[number];
  @ApiProperty({ format: 'uuid', description: 'The invoice or featured listing paid for' })
  @IsUUID()
  targetId!: string;
  @ApiProperty({ format: 'uuid', description: 'The Digital Ekub account the money was sent to' })
  @IsUUID()
  companyAccountId!: string;
  @ApiPropertyOptional({ example: '500.00', description: 'The amount sent; must equal the amount due' })
  @IsOptional()
  @Matches(/^\d{1,13}\.\d{2}$/)
  amount?: string;
  @ApiProperty({ type: Date }) @Type(() => Date) @IsDate() paidAt!: Date;
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  externalReference?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() evidenceFileId?: string;
}

export class ManualPaymentDecisionDto extends DepositDecisionDto {}

// ---------------------------------------------------------------- responses

export class ManualPaymentResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: PURPOSES }) purpose!: string;
  @ApiProperty() targetId!: string;
  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'REJECTED'] }) status!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty() providerCode!: string;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty({ nullable: true, type: String, description: 'Why it was not accepted' })
  rejectionReason!: string | null;
  @ApiProperty() paidAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class ManualPaymentList {
  @ApiProperty({ type: [ManualPaymentResponse] }) data!: ManualPaymentResponse[];
}

export class FeaturedListingResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() days!: number;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ enum: ['AWAITING_PAYMENT', 'ACTIVE', 'EXPIRED', 'REJECTED', 'CANCELLED'] }) status!: string;
  @ApiProperty({ nullable: true, type: Date }) startsAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) endsAt!: Date | null;
  @ApiProperty({ type: [ManualPaymentResponse] }) payments!: ManualPaymentResponse[];
  @ApiProperty() createdAt!: Date;
}

export class FeaturedPrice {
  @ApiProperty({ type: MoneyResponse }) perDay!: MoneyResponse;
  @ApiProperty({ nullable: true, type: String, example: '50.00 ETB' }) label!: string | null;
  @ApiProperty({ type: FeeDisclosure }) disclosure!: FeeDisclosure;
  @ApiProperty() maxDays!: number;
}

export class FeaturedOverview {
  @ApiProperty({ type: FeaturedPrice, nullable: true, description: 'null: not offered yet' })
  price!: FeaturedPrice | null;
  @ApiProperty({ type: [FeaturedListingResponse] }) listings!: FeaturedListingResponse[];
}

export class FeaturedRequested {
  @ApiProperty({ type: FeaturedListingResponse }) listing!: FeaturedListingResponse;
  @ApiProperty({ type: [ReceivingAccountResponse], description: 'Send the amount to one of these' })
  payTo!: ReceivingAccountResponse[];
}

export class SubscriptionByTransfer {
  @ApiProperty({ type: SubscriptionResponse }) subscription!: SubscriptionResponse;
  @ApiProperty({ type: InvoiceResponse }) invoice!: InvoiceResponse;
  @ApiProperty({ type: [ReceivingAccountResponse], description: 'Send the invoice total to one of these' })
  payTo!: ReceivingAccountResponse[];
}

export class CompanyAccountsToPay {
  @ApiProperty({ type: [ReceivingAccountResponse] }) data!: ReceivingAccountResponse[];
}

export class ManualPaymentPayer {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) phoneMasked!: string | null;
  @ApiProperty() kycLevel!: string;
  @ApiProperty({ type: TrustResponse }) trust!: TrustResponse;
}

export class ManualPaymentPaidInto {
  @ApiProperty() providerCode!: string;
  @ApiProperty() accountMasked!: string;
}

export class StaffManualPayment extends ManualPaymentResponse {
  @ApiProperty({ type: ManualPaymentPayer }) payer!: ManualPaymentPayer;
  @ApiProperty({ type: MoneyResponse, nullable: true, description: 'What was due' })
  expected!: MoneyResponse | null;
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'The plan invoice or featured listing paid for',
  })
  target!: Record<string, unknown> | null;
  @ApiProperty({ type: ManualPaymentPaidInto }) paidInto!: ManualPaymentPaidInto;
  @ApiProperty({ type: [String] }) riskFlags!: string[];
  @ApiProperty() hasEvidence!: boolean;
}

export class StaffManualPaymentPage {
  @ApiProperty({ type: [StaffManualPayment] }) data!: StaffManualPayment[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

// ---------------------------------------------------------------- customer

@ApiTags('manual-payments')
@ApiBearerAuth()
@Controller()
export class ManualPaymentsController {
  constructor(
    private readonly payments: ManualPaymentsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly receiving: ReceivingAccounts,
  ) {}

  /** Digital Ekub's receiving accounts, for paying a plan or a featured listing by transfer. */
  @Get('company-accounts')
  @Authenticated()
  @ApiOkResponse({ type: CompanyAccountsToPay })
  async companyAccounts(): Promise<CompanyAccountsToPay> {
    return { data: await this.receiving.forCollector('COMPANY', null) } as CompanyAccountsToPay;
  }

  @Get('ekubs/:id/featured')
  @Authenticated()
  @ApiOkResponse({ type: FeaturedOverview })
  featured(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FeaturedOverview> {
    return as(this.payments.featuredFor(p, id));
  }

  /** Show a public Ekub first on Discover for some days; pay by transfer, staff confirm. */
  @Post('ekubs/:id/featured')
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'featured', limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: FeaturedRequested })
  requestFeatured(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestFeaturedDto,
    @Req() req: Request,
  ): Promise<FeaturedRequested> {
    return as(this.payments.requestFeatured(p, id, dto.days, clientInfo(req)));
  }

  /** Start a paid plan to be paid by transfer: the invoice and where to send it. */
  @Post('subscriptions/by-transfer')
  @RequirePermission('subscription:manage_own')
  @Idempotent()
  @RateLimit({ name: 'subscribe', limit: 5, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: SubscriptionByTransfer })
  async subscribeByTransfer(
    @CurrentPrincipal() p: Principal,
    @Body() dto: SubscribeByTransferDto,
    @Req() req: Request,
  ): Promise<SubscriptionByTransfer> {
    // No invoice before there is an account to send the money to: it would only wait, unpaid.
    if (!(await this.receiving.companyAccountActive())) {
      throw new AppError('OPERATING_MODE_NOT_AVAILABLE', 'Digital Ekub has no receiving account yet');
    }
    const started = await this.subscriptions.startByTransfer(p, dto.planId, clientInfo(req));
    const payTo = await this.receiving.forCollector('COMPANY', null);
    return { ...started, payTo } as unknown as SubscriptionByTransfer;
  }

  /** "I sent it": the amount, the account, and the transaction ID or a screenshot. */
  @Post('manual-payments')
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'manual-payment', limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: ManualPaymentResponse })
  report(
    @CurrentPrincipal() p: Principal,
    @Body() dto: ReportTransferDto,
    @Req() req: Request,
  ): Promise<ManualPaymentResponse> {
    return as(this.payments.report(p, dto, clientInfo(req)));
  }

  @Get('manual-payments')
  @Authenticated()
  @ApiOkResponse({ type: ManualPaymentList })
  mine(@CurrentPrincipal() p: Principal): Promise<ManualPaymentList> {
    return as(this.payments.mine(p.userId));
  }
}

// ---------------------------------------------------------------- staff

export class ManualPaymentsQuery extends DepositsQuery {}

@ApiTags('admin-collections')
@ApiBearerAuth()
@AdminApi()
@Controller('admin')
export class AdminManualPaymentsController {
  constructor(private readonly payments: ManualPaymentsService) {}

  /** Transfers for plans and featured listings, with the payer's KYC level and trust. */
  @Get('manual-payments')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: StaffManualPaymentPage })
  list(@Query() q: ManualPaymentsQuery): Promise<StaffManualPaymentPage> {
    return as(
      this.payments.staffList({ status: q.status ?? 'PENDING', limit: pageLimit(q), cursor: q.cursor }),
    );
  }

  /** 60-second link to the screenshot; every view is written to the audit log. */
  @Get('manual-payments/:id/evidence-url')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: FileUrlResponse })
  evidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.payments.evidenceUrl(p, id, clientInfo(req)));
  }

  /** Approve (books the revenue and starts the plan or listing) or reject with a reason. */
  @Post('manual-payments/:id/decision')
  @Idempotent()
  @RequirePermission('payments:resolve')
  @HttpCode(200)
  @ApiOkResponse({ type: ManualPaymentResponse })
  decide(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ManualPaymentDecisionDto,
    @Req() req: Request,
  ): Promise<ManualPaymentResponse> {
    return as(this.payments.decide(p, id, dto, clientInfo(req)));
  }
}
