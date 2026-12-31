import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ethiopianMsisdn, MSISDN } from '../../../common/validation/msisdn';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  ApprovalRequestStatus,
  ApprovalRequestType,
  BillingInterval,
  FeeBearer,
  FeeCalculation,
  FeeKind,
  PlanTier,
  ReconResolution,
  ReconResult,
  RefundStatus,
} from '@prisma/client';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { say } from '../../../common/validation/validation.pipe';
import { ORGANIZER_REPORTS } from '../../administration/application/reports.service';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { AdjustmentsService } from '../application/adjustments.service';
import { ApprovalsService, type ApprovalScope } from '../application/approvals.service';
import { FeeSchedulesService } from '../application/fee-schedules.service';
import { ReconciliationService } from '../application/reconciliation.service';
import { RefundsService } from '../application/refunds.service';
import { SubscriptionsService } from '../application/subscriptions.service';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;
const MONEY = /^\d{1,13}\.\d{2}$/;
const CODE = /^[A-Z0-9_]{2,50}$/;
/** Birr as people type it: 299, 299.5 or 299.50. */
const BIRR = /^\d{1,13}(\.\d{1,2})?$/;
const ACCOUNT = /^(CUSTODY|TRACKING):[A-Z_]+:[A-Z_]+(:[A-Za-z0-9_-]{1,64})?$/;

const APPROVAL_TYPES = [
  'FEE_SCHEDULE_ACTIVATION',
  'ROLE_GRANT',
  'LEDGER_ADJUSTMENT',
  'OBLIGATION_WAIVER',
  'REFUND',
  'SYSTEM_CONFIG_CHANGE',
  'GROUP_TERMINATION',
  'COMPANY_ACCOUNT_ACTIVATION',
  'COMPANY_PAYOUT',
  'GUARANTEE_COVER',
];
const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'EXECUTED'];
const REFUND_STATUSES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
];
const RECON_RESULTS = [
  'MATCHED',
  'AMOUNT_MISMATCH',
  'STATUS_MISMATCH',
  'MISSING_INTERNAL',
  'MISSING_AT_PROVIDER',
  'DUPLICATE',
];
const RECON_RESOLUTIONS = ['UNRESOLVED', 'RESOLVED_NO_ACTION', 'RESOLVED_ADJUSTED', 'ESCALATED'];

// ====================================================================== requests

export class ApprovalsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: APPROVAL_STATUSES })
  @IsOptional()
  @IsIn(APPROVAL_STATUSES)
  status?: ApprovalRequestStatus;
  @ApiPropertyOptional({ enum: APPROVAL_TYPES })
  @IsOptional()
  @IsIn(APPROVAL_TYPES)
  type?: ApprovalRequestType;
  @ApiPropertyOptional({
    enum: ['TO_DECIDE', 'ASKED_BY_ME'],
    description: 'Only what waits on me to decide, or only what I asked for. Empty: both.',
  })
  @IsOptional()
  @IsIn(['TO_DECIDE', 'ASKED_BY_ME'])
  scope?: ApprovalScope;
}

export class DecideDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class RefundsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: REFUND_STATUSES }) @IsOptional() @IsIn(REFUND_STATUSES) status?: RefundStatus;
}

export class CreateRefundDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() paymentId!: string;
  @ApiProperty({ example: '1000.00' }) @Matches(MONEY) amount!: string;
  @ApiProperty({ example: 'DISPUTE_UPHELD' }) @Matches(CODE) reasonCode!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() contributionId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() disputeId?: string;
}

export class NoteDto {
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class RequiredNoteDto {
  @ApiProperty({ minLength: 5, maxLength: 1000 }) @IsString() @MinLength(5) @MaxLength(1000) note!: string;
}

export class StartReconDto {
  @ApiProperty({ example: 'SANDBOX' }) @Matches(CODE) providerCode!: string;
  @ApiProperty({ type: Date }) @Type(() => Date) @IsDate() periodStart!: Date;
  @ApiProperty({ type: Date }) @Type(() => Date) @IsDate() periodEnd!: Date;
}

export class ReconRecordsQuery extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() runId?: string;
  @ApiPropertyOptional({ enum: RECON_RESULTS }) @IsOptional() @IsIn(RECON_RESULTS) result?: ReconResult;
  @ApiPropertyOptional({ enum: RECON_RESOLUTIONS })
  @IsOptional()
  @IsIn(RECON_RESOLUTIONS)
  resolution?: ReconResolution;
}

export class JournalLineDto {
  @ApiProperty({ example: 'CUSTODY:LIABILITY:SUSPENSE' }) @Matches(ACCOUNT) accountCode!: string;
  @ApiProperty({ enum: ['DEBIT', 'CREDIT'] }) @IsIn(['DEBIT', 'CREDIT']) direction!: 'DEBIT' | 'CREDIT';
  @ApiProperty({ example: '10.00' }) @Matches(MONEY) amount!: string;
}

export class AdjustmentDto {
  @ApiProperty({ enum: ['CUSTODY', 'TRACKING'] }) @IsIn(['CUSTODY', 'TRACKING']) book!:
    'CUSTODY' | 'TRACKING';
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() groupId?: string;
  @ApiProperty({ maxLength: 300 }) @IsString() @MinLength(5) @MaxLength(300) description!: string;
  @ApiProperty({ type: [JournalLineDto] })
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  lines!: JournalLineDto[];
}

export class LedgerAdjustmentDto extends AdjustmentDto {
  @ApiProperty({ minLength: 5, maxLength: 1000 }) @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}

export class ResolveReconDto {
  @ApiProperty({ enum: ['NO_ACTION', 'ESCALATE', 'ADJUST'] })
  @IsIn(['NO_ACTION', 'ESCALATE', 'ADJUST'])
  resolution!: 'NO_ACTION' | 'ESCALATE' | 'ADJUST';

  @ApiProperty({ minLength: 5, maxLength: 1000 }) @IsString() @MinLength(5) @MaxLength(1000) note!: string;

  @ApiPropertyOptional({ type: AdjustmentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AdjustmentDto)
  adjustment?: AdjustmentDto;
}

export class ResolvePaymentDto {
  @ApiProperty({ enum: ['FAIL', 'APPLY_SUSPENSE', 'REFUND_SUSPENSE'] })
  @IsIn(['FAIL', 'APPLY_SUSPENSE', 'REFUND_SUSPENSE'])
  action!: 'FAIL' | 'APPLY_SUSPENSE' | 'REFUND_SUSPENSE';

  @ApiProperty({ minLength: 5, maxLength: 1000 }) @IsString() @MinLength(5) @MaxLength(1000) note!: string;
}

export class DisclosureDto {
  @ApiProperty({ maxLength: 1000 }) @IsString() @MinLength(1) @MaxLength(1000) am!: string;
  @ApiProperty({ maxLength: 1000 }) @IsString() @MinLength(1) @MaxLength(1000) en!: string;
}

const FEE_KINDS: FeeKind[] = [
  'SUBSCRIPTION',
  'CONTRIBUTION_SERVICE_FEE',
  'PAYOUT_SERVICE_FEE',
  'LATE_FEE_SHARE',
  'GUARANTEE_FUND',
  'FEATURED_LISTING',
];

export class CreateFeeScheduleDto {
  @ApiProperty({ example: 'CONTRIBUTION_FEE' }) @Matches(CODE) code!: string;
  @ApiProperty({ enum: FEE_KINDS })
  @IsIn(FEE_KINDS)
  kind!: FeeKind;
  @ApiProperty({ enum: ['FIXED', 'BASIS_POINTS', 'FIXED_PLUS_BASIS_POINTS'] })
  @IsIn(['FIXED', 'BASIS_POINTS', 'FIXED_PLUS_BASIS_POINTS'])
  calculation!: FeeCalculation;
  @ApiPropertyOptional({ example: '5.00' }) @IsOptional() @Matches(MONEY) fixedAmount?: string;
  /** At most 20%, except the platform's share of a late fee, which may be up to all of it. */
  @ApiPropertyOptional({ minimum: 0, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  basisPoints?: number;
  @ApiPropertyOptional({ example: '1.00' }) @IsOptional() @Matches(MONEY) minAmount?: string;
  @ApiPropertyOptional({ example: '100.00' }) @IsOptional() @Matches(MONEY) maxAmount?: string;
  @ApiProperty({ enum: ['PAYER', 'RECIPIENT', 'PLATFORM'] })
  @IsIn(['PAYER', 'RECIPIENT', 'PLATFORM'])
  bearer!: FeeBearer;
  @ApiPropertyOptional({
    example: 'BASIC',
    description:
      'Commission (PAYOUT_SERVICE_FEE) only: the code of the plan this rate is for, like BASIC. Give bigger plans a lower rate. ' +
      'Empty: the general rate, for organizers without a plan or whose plan has no rate of its own; set it highest.',
  })
  @IsOptional()
  @Matches(CODE, say('Plan: the plan’s code in CAPITAL letters, like BASIC'))
  planCode?: string;
  @ApiProperty({ type: DisclosureDto })
  @ValidateNested()
  @Type(() => DisclosureDto)
  disclosureText!: DisclosureDto;
  @ApiProperty({ type: Date }) @Type(() => Date) @IsDate() effectiveFrom!: Date;
}

export class SubmitFeeScheduleDto {
  @ApiProperty({ maxLength: 200, description: 'Reference of the legal/regulatory sign-off' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  legalApprovalRef!: string;
  @ApiProperty({ minLength: 5, maxLength: 1000 }) @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}

/** What a plan allows. Each box left empty uses the free plan's number. */
export class PlanLimitsDto {
  @ApiPropertyOptional({
    type: Number,
    description: 'Ekubs an organizer can run at the same time. Example: 5. Empty: the free plan’s number.',
    example: 5,
  })
  @IsOptional()
  @IsInt(say('Active Ekubs: a whole number, like 5'))
  @Min(1, say('Active Ekubs: at least 1'))
  @Max(1000, say('Active Ekubs: at most 1000'))
  maxActiveGroups?: number;

  @ApiPropertyOptional({
    type: Number,
    description: 'Members one Ekub can have. Example: 50 (at most 500). Empty: the free plan’s number.',
    example: 50,
  })
  @IsOptional()
  @IsInt(say('Members per Ekub: a whole number, like 50'))
  @Min(2, say('Members per Ekub: at least 2'))
  @Max(500, say('Members per Ekub: at most 500'))
  maxMembersPerGroup?: number;

  @ApiPropertyOptional({
    type: String,
    description:
      'Biggest pot one round can have, in birr: the contribution times the members. Example: 50000. ' +
      'Applies to Ekubs the organizer or each winner collects. Empty: no limit.',
    example: '50000',
  })
  @IsOptional()
  @Matches(BIRR, say('Biggest pot a round: birr, like 50000'))
  maxPotPerRound?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Organizers on this plan can list public Ekubs in Discover.',
  })
  @IsOptional()
  @IsBoolean()
  publicGroups?: boolean;

  @ApiPropertyOptional({
    type: [String],
    enum: ORGANIZER_REPORTS,
    description:
      'Reports organizers can download: CONTRIBUTION_STATEMENT, ROUND_SUMMARY, MEMBER_STANDING. One per line.',
  })
  @IsOptional()
  @IsIn(ORGANIZER_REPORTS, {
    each: true,
    ...say('Reports: CONTRIBUTION_STATEMENT, ROUND_SUMMARY or MEMBER_STANDING'),
  })
  reports?: string[];
}

export class CreatePlanDto {
  @ApiProperty({
    example: 'BASIC',
    description:
      'A short name in CAPITAL letters, digits or _ (2 to 50), like BASIC. The same code again makes a new version.',
  })
  @Matches(CODE, say('Code: CAPITAL letters, digits or _ only, like BASIC'))
  code!: string;
  @ApiProperty({ maxLength: 100, example: 'Basic', description: 'The name organizers see, like Basic.' })
  @IsString()
  @MinLength(2, say('Name: at least 2 letters'))
  @MaxLength(100)
  name!: string;
  @ApiProperty({
    enum: ['FREE', 'PREMIUM', 'PROFESSIONAL', 'ENTERPRISE'],
    description: 'PREMIUM or higher for a paid plan. FREE does not count as a subscription.',
  })
  @IsIn(['FREE', 'PREMIUM', 'PROFESSIONAL', 'ENTERPRISE'])
  tier!: PlanTier;
  @ApiProperty({ enum: ['MONTHLY', 'QUARTERLY', 'YEARLY'] })
  @IsIn(['MONTHLY', 'QUARTERLY', 'YEARLY'])
  billingInterval!: BillingInterval;
  @ApiProperty({ example: '299', description: 'Price in birr for each period, like 299 or 299.50.' })
  @Matches(BIRR, say('Price: birr, like 299 or 299.50'))
  price!: string;
  @ApiProperty({
    type: PlanLimitsDto,
    description: 'What the plan allows. Leave a box empty to use the free plan’s number.',
  })
  @IsObject(say('Limits are missing'))
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  limits!: PlanLimitsDto;
}

export class SubscribeDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() planId!: string;
  @ApiProperty({ example: 'SANDBOX' }) @Matches(CODE) providerCode!: string;
  @ApiPropertyOptional({ example: '+251911234567' })
  @IsOptional()
  @Transform(({ value }) => ethiopianMsisdn(value))
  @Matches(MSISDN, say('Wallet number: the phone number of the wallet, like 0911 234 567'))
  payerAccount?: string;
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Pay from one of my saved accounts instead of typing a number',
  })
  @IsOptional()
  @IsUUID()
  payoutAccountId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  returnUrl?: string;
}

export class CancelSubscriptionDto {
  @ApiProperty({ default: true }) @IsBoolean() atPeriodEnd!: boolean;
}

// ====================================================================== responses

export class ApprovalDecisionResponse {
  @ApiProperty() approverId!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) decision!: string;
  @ApiProperty({ nullable: true, type: String }) note!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ApprovalResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: APPROVAL_TYPES }) type!: string;
  @ApiProperty({ enum: APPROVAL_STATUSES }) status!: string;
  @ApiProperty() targetType!: string;
  @ApiProperty({ nullable: true, type: String }) targetId!: string | null;
  @ApiProperty({ type: Object }) payload!: unknown;
  @ApiProperty() reason!: string;
  @ApiProperty() requestedById!: string;
  @ApiProperty() requiredApprovals!: number;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) executedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: [ApprovalDecisionResponse] }) decisions!: ApprovalDecisionResponse[];
  @ApiProperty({ description: 'The staff roles that may decide it, by name' }) whoDecides!: string;
  @ApiProperty({ description: 'Waiting, and the person asking may decide it now' }) youCanDecide!: boolean;
}

export class ApprovalPage {
  @ApiProperty({ type: [ApprovalResponse] }) data!: ApprovalResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class RefundPaymentRef {
  @ApiProperty() reference!: string;
  @ApiProperty() status!: string;
}

export class RefundResponse {
  @ApiProperty() id!: string;
  @ApiProperty() originalPaymentId!: string;
  @ApiProperty({ nullable: true, type: String }) contributionId!: string | null;
  @ApiProperty({ nullable: true, type: String }) disputeId!: string | null;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty() reasonCode!: string;
  @ApiProperty({ enum: REFUND_STATUSES }) status!: string;
  @ApiProperty() requestedById!: string;
  @ApiProperty({ nullable: true, type: String }) reviewedById!: string | null;
  @ApiProperty({ nullable: true, type: String }) decisionNote!: string | null;
  @ApiProperty({ nullable: true, type: RefundPaymentRef }) refundPayment!: RefundPaymentRef | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class RefundPage {
  @ApiProperty({ type: [RefundResponse] }) data!: RefundResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class ReconRunResponse {
  @ApiProperty() id!: string;
  @ApiProperty() providerId!: string;
  @ApiProperty() periodStart!: Date;
  @ApiProperty() periodEnd!: Date;
  @ApiProperty({ enum: ['RUNNING', 'COMPLETED', 'FAILED'] }) status!: string;
  @ApiProperty({ type: Object, nullable: true }) totals!: unknown;
  @ApiProperty() startedAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) finishedAt!: Date | null;
}

export class ReconRunPage {
  @ApiProperty({ type: [ReconRunResponse] }) data!: ReconRunResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class ReconRecordResponse {
  @ApiProperty() id!: string;
  @ApiProperty() runId!: string;
  @ApiProperty({ nullable: true, type: String }) providerReference!: string | null;
  @ApiProperty({ nullable: true, type: String }) paymentTransactionId!: string | null;
  @ApiProperty({ nullable: true, type: MoneyResponse }) providerAmount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: MoneyResponse }) internalAmount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: String }) providerStatus!: string | null;
  @ApiProperty({ nullable: true, type: String }) internalStatus!: string | null;
  @ApiProperty({ enum: RECON_RESULTS }) result!: string;
  @ApiProperty({ enum: RECON_RESOLUTIONS }) resolution!: string;
  @ApiProperty({ nullable: true, type: String }) resolvedById!: string | null;
  @ApiProperty({ nullable: true, type: Date }) resolvedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) resolutionNote!: string | null;
  @ApiProperty({ nullable: true, type: String }) adjustmentLedgerTxnId!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ReconRecordPage {
  @ApiProperty({ type: [ReconRecordResponse] }) data!: ReconRecordResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class ReconResolveResponse {
  @ApiProperty({ type: ReconRecordResponse }) record!: ReconRecordResponse;
  @ApiProperty({ nullable: true, type: String }) approvalId!: string | null;
}

export class PaymentResolutionResponse {
  @ApiProperty() paymentId!: string;
  @ApiProperty({ enum: ['FAIL', 'APPLY_SUSPENSE', 'REFUND_SUSPENSE'] }) action!: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() approvalId?: string;
  @ApiPropertyOptional() refundId?: string;
}

export class FeeScheduleResponse {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() version!: number;
  @ApiProperty() kind!: string;
  @ApiProperty() calculation!: string;
  @ApiProperty({ nullable: true, type: MoneyResponse }) fixedAmount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: Number }) basisPoints!: number | null;
  @ApiProperty({ nullable: true, type: MoneyResponse }) minAmount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: MoneyResponse }) maxAmount!: MoneyResponse | null;
  @ApiProperty() bearer!: string;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Plan this commission is for; null: the general rate',
  })
  planCode!: string | null;
  @ApiProperty({ enum: ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'RETIRED'] }) status!: string;
  @ApiProperty({ nullable: true, type: String }) legalApprovalRef!: string | null;
  @ApiProperty({ type: Object }) disclosureText!: unknown;
  @ApiProperty() effectiveFrom!: Date;
  @ApiProperty({ nullable: true, type: Date }) effectiveTo!: Date | null;
  @ApiProperty() createdById!: string;
  @ApiProperty() createdAt!: Date;
}

export class FeeScheduleList {
  @ApiProperty({ description: 'Fee assessment is off in this release; schedules are records only' })
  feeAssessmentEnabled!: boolean;
  @ApiProperty({ type: [FeeScheduleResponse] }) data!: FeeScheduleResponse[];
}

export class FeeScheduleSubmitted {
  @ApiProperty({ type: FeeScheduleResponse }) feeSchedule!: FeeScheduleResponse;
  @ApiProperty() approvalId!: string;
}

export class CommissionResponse {
  @ApiProperty({ example: '3%' }) label!: string;
  @ApiProperty({ nullable: true, type: Number, example: 300 }) basisPoints!: number | null;
}

export class PlanResponse {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() version!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['FREE', 'PREMIUM', 'PROFESSIONAL', 'ENTERPRISE'] }) tier!: string;
  @ApiProperty({ enum: ['MONTHLY', 'QUARTERLY', 'YEARLY'] }) billingInterval!: string;
  @ApiProperty({ type: MoneyResponse }) price!: MoneyResponse;
  @ApiProperty({ type: Object }) limits!: unknown;
  @ApiProperty() isActive!: boolean;
  @ApiPropertyOptional({
    nullable: true,
    type: CommissionResponse,
    description:
      'In the plans list: the commission on Ekubs paid through the Digital Ekub account for organizers on this plan (its own rate, or the general one); null: none set',
  })
  companyCommission?: CommissionResponse | null;
}

export class SubscriptionResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['PENDING', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED'] })
  status!: string;
  @ApiProperty({ type: PlanResponse }) plan!: PlanResponse;
  @ApiProperty() currentPeriodStart!: Date;
  @ApiProperty() currentPeriodEnd!: Date;
  @ApiProperty() cancelAtPeriodEnd!: boolean;
  @ApiProperty({ nullable: true, type: Date }) cancelledAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class AdminSubscriptionResponse extends SubscriptionResponse {
  @ApiProperty() userId!: string;
}

export class AdminSubscriptionPage {
  @ApiProperty({ type: [AdminSubscriptionResponse] }) data!: AdminSubscriptionResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class EntitlementsResponse {
  @ApiProperty({ enum: ['FREE', 'PREMIUM', 'PROFESSIONAL', 'ENTERPRISE'] }) tier!: string;
  @ApiProperty() maxActiveGroups!: number;
  @ApiProperty() maxMembersPerGroup!: number;
  @ApiProperty({
    nullable: true,
    type: MoneyResponse,
    description:
      'Biggest pot a round (contribution × members) for Ekubs the organizer or winner collects; null: no limit',
  })
  maxPotPerRound!: MoneyResponse | null;
  @ApiProperty() publicGroups!: boolean;
}

export class MySubscriptionResponse {
  @ApiProperty({ nullable: true, type: SubscriptionResponse }) subscription!: SubscriptionResponse | null;
  @ApiProperty({ type: EntitlementsResponse }) entitlements!: EntitlementsResponse;
  @ApiProperty({
    nullable: true,
    type: CommissionResponse,
    description:
      'The commission this organizer pays now on Ekubs paid through the Digital Ekub account; null: none set',
  })
  companyCommission!: CommissionResponse | null;
}

export class InvoiceResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'INV-2026-000001' }) number!: string;
  @ApiProperty() subscriptionId!: string;
  @ApiProperty() periodStart!: Date;
  @ApiProperty() periodEnd!: Date;
  @ApiProperty({ type: MoneyResponse }) subtotal!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) taxAmount!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) total!: MoneyResponse;
  @ApiProperty({ enum: ['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE'] }) status!: string;
  @ApiProperty() dueAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) paidAt!: Date | null;
  @ApiProperty({ type: Object }) lines!: unknown;
  @ApiProperty() createdAt!: Date;
}

export class SubscriptionPaymentRef {
  @ApiProperty() paymentId!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: Object, nullable: true }) nextAction!: unknown;
  @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
}

export class SubscriptionStartedResponse {
  @ApiProperty({ type: SubscriptionResponse }) subscription!: SubscriptionResponse;
  @ApiProperty({ type: InvoiceResponse }) invoice!: InvoiceResponse;
  @ApiProperty({ type: SubscriptionPaymentRef }) payment!: SubscriptionPaymentRef;
}

// ====================================================================== staff controllers

@ApiTags('admin-approvals')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/approval-requests')
export class AdminApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  /** Every staff member: what waits on them, and what they asked for. */
  @Get()
  @RequirePermission('approvals:read')
  @ApiOkResponse({ type: ApprovalPage })
  list(@CurrentPrincipal() staff: Principal, @Query() q: ApprovalsQuery): Promise<ApprovalPage> {
    return as(
      this.approvals.list(staff, {
        status: q.status,
        type: q.type,
        scope: q.scope,
        limit: pageLimit(q),
        cursor: q.cursor,
      }),
    );
  }

  @Get(':id')
  @RequirePermission('approvals:read')
  @ApiOkResponse({ type: ApprovalResponse })
  get(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApprovalResponse> {
    return as(this.approvals.get(id, staff));
  }

  /** Approver ≠ requester; the type's own permission is required too; execution is in the same transaction. */
  @Post(':id/decide')
  @RequirePermission('approvals:decide')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: ApprovalResponse })
  decide(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideDto,
    @Req() req: Request,
  ): Promise<ApprovalResponse> {
    return as(this.approvals.decide(p, id, dto, clientInfo(req)));
  }
}

@ApiTags('admin-refunds')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/refunds')
export class AdminRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Get()
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: RefundPage })
  list(@Query() q: RefundsQuery): Promise<RefundPage> {
    return as(this.refunds.list({ status: q.status, limit: pageLimit(q), cursor: q.cursor }));
  }

  @Get(':id')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: RefundResponse })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<RefundResponse> {
    return as(this.refunds.get(id));
  }

  @Post()
  @RequirePermission('refunds:request')
  @Idempotent()
  @ApiCreatedResponse({ type: RefundResponse })
  create(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreateRefundDto,
    @Req() req: Request,
  ): Promise<RefundResponse> {
    return as(this.refunds.request(p, dto, clientInfo(req)));
  }

  /** Maker-checker; reserves the money and sends the provider refund. Settlement needs provider evidence. */
  @Post(':id/approve')
  @RequirePermission('refunds:approve')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: RefundResponse })
  approve(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NoteDto,
    @Req() req: Request,
  ): Promise<RefundResponse> {
    return as(this.refunds.approve(p, id, dto.note, clientInfo(req)));
  }

  @Post(':id/reject')
  @RequirePermission('refunds:approve')
  @HttpCode(200)
  @ApiOkResponse({ type: RefundResponse })
  reject(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequiredNoteDto,
    @Req() req: Request,
  ): Promise<RefundResponse> {
    return as(this.refunds.reject(p, id, dto.note, clientInfo(req)));
  }
}

@ApiTags('admin-reconciliation')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/reconciliation')
export class AdminReconciliationController {
  constructor(private readonly recon: ReconciliationService) {}

  @Get('runs')
  @RequirePermission('recon:run')
  @ApiOkResponse({ type: ReconRunPage })
  runs(@Query() q: PageQuery): Promise<ReconRunPage> {
    return as(this.recon.listRuns({ limit: pageLimit(q), cursor: q.cursor }));
  }

  /** On-demand run for a period (the 02:00 job runs yesterday automatically). Idempotent per period. */
  @Post('runs')
  @RequirePermission('recon:run')
  @HttpCode(200)
  @ApiOkResponse({ type: ReconRunResponse })
  start(
    @CurrentPrincipal() p: Principal,
    @Body() dto: StartReconDto,
    @Req() req: Request,
  ): Promise<ReconRunResponse> {
    return as(
      this.recon.run(dto.providerCode, { start: dto.periodStart, end: dto.periodEnd }, p, clientInfo(req)),
    );
  }

  @Get('records')
  @RequirePermission('recon:run')
  @ApiOkResponse({ type: ReconRecordPage })
  records(@Query() q: ReconRecordsQuery): Promise<ReconRecordPage> {
    return as(
      this.recon.listRecords({
        runId: q.runId,
        result: q.result,
        resolution: q.resolution,
        limit: pageLimit(q),
        cursor: q.cursor,
      }),
    );
  }

  @Post('records/:id/resolve')
  @RequirePermission('recon:resolve')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: ReconResolveResponse })
  resolve(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveReconDto,
    @Req() req: Request,
  ): Promise<ReconResolveResponse> {
    return as(this.recon.resolve(p, id, dto, clientInfo(req)));
  }
}

@ApiTags('admin-ledger')
@ApiBearerAuth()
@AdminApi()
@Controller('admin')
export class AdminFinanceActionsController {
  constructor(private readonly adjustments: AdjustmentsService) {}

  /** Creates a LEDGER_ADJUSTMENT approval request; posted only when a different person approves it. */
  @Post('ledger/adjustments')
  @RequirePermission('ledger:request_adjustment')
  @Idempotent()
  @ApiCreatedResponse({ type: ApprovalResponse })
  adjust(
    @CurrentPrincipal() p: Principal,
    @Body() dto: LedgerAdjustmentDto,
    @Req() req: Request,
  ): Promise<ApprovalResponse> {
    return as(this.adjustments.request(p, dto, clientInfo(req)));
  }

  @Post('payments/:id/resolve')
  @RequirePermission('payments:resolve')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: PaymentResolutionResponse })
  resolvePayment(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolvePaymentDto,
    @Req() req: Request,
  ): Promise<PaymentResolutionResponse> {
    return as(this.adjustments.resolvePayment(p, id, dto, clientInfo(req)));
  }
}

@ApiTags('admin-fees')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/fee-schedules')
export class AdminFeeSchedulesController {
  constructor(private readonly fees: FeeSchedulesService) {}

  @Get()
  @RequirePermission('fees:manage')
  @ApiOkResponse({ type: FeeScheduleList })
  list(): Promise<FeeScheduleList> {
    return as(this.fees.list());
  }

  @Post()
  @RequirePermission('fees:manage')
  @ApiCreatedResponse({ type: FeeScheduleResponse })
  create(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreateFeeScheduleDto,
    @Req() req: Request,
  ): Promise<FeeScheduleResponse> {
    return as(this.fees.create(p, dto, clientInfo(req)));
  }

  @Post(':id/submit')
  @RequirePermission('fees:manage')
  @HttpCode(200)
  @ApiOkResponse({ type: FeeScheduleSubmitted })
  submit(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeeScheduleDto,
    @Req() req: Request,
  ): Promise<FeeScheduleSubmitted> {
    return as(this.fees.submit(p, id, dto, clientInfo(req)));
  }
}

@ApiTags('admin-subscriptions')
@ApiBearerAuth()
@AdminApi()
@Controller('admin')
export class AdminSubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('subscriptions')
  @RequirePermission('subscriptions:manage')
  @ApiOkResponse({ type: AdminSubscriptionPage })
  list(@Query() q: PageQuery): Promise<AdminSubscriptionPage> {
    return as(this.subscriptions.adminList({ limit: pageLimit(q), cursor: q.cursor }));
  }

  @Get('plans')
  @RequirePermission('subscriptions:manage')
  @ApiOkResponse({ type: [PlanResponse] })
  plans(): Promise<PlanResponse[]> {
    return as(this.subscriptions.adminPlans());
  }

  @Post('plans')
  @RequirePermission('subscriptions:manage')
  @ApiCreatedResponse({ type: PlanResponse })
  createPlan(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreatePlanDto,
    @Req() req: Request,
  ): Promise<PlanResponse> {
    return as(this.subscriptions.createPlan(p, dto, clientInfo(req)));
  }
}

// ====================================================================== customer controller

@ApiTags('subscriptions')
@ApiBearerAuth()
@Controller()
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('subscription-plans')
  @RequirePermission('subscription:manage_own')
  @ApiOkResponse({ type: [PlanResponse] })
  plans(): Promise<PlanResponse[]> {
    return as(this.subscriptions.plans());
  }

  @Get('subscriptions/me')
  @RequirePermission('subscription:manage_own')
  @ApiOkResponse({ type: MySubscriptionResponse })
  me(@CurrentPrincipal() p: Principal): Promise<MySubscriptionResponse> {
    return as(this.subscriptions.me(p.userId));
  }

  /** Opens an invoice and starts its collection; the plan activates only on verified payment. */
  @Post('subscriptions')
  @RequirePermission('subscription:manage_own')
  @Idempotent()
  @HttpCode(202)
  @RateLimit({ name: 'subscribe', limit: 5, windowSeconds: 3600, by: 'user' })
  @ApiAcceptedResponse({ type: SubscriptionStartedResponse })
  subscribe(
    @CurrentPrincipal() p: Principal,
    @Body() dto: SubscribeDto,
    @Req() req: Request,
  ): Promise<SubscriptionStartedResponse> {
    const key = req.headers['idempotency-key'] as string;
    return as(this.subscriptions.subscribe(p, dto, key, clientInfo(req)));
  }

  @Post('subscriptions/me/cancel')
  @RequirePermission('subscription:manage_own')
  @RequireStepUp()
  @HttpCode(200)
  @ApiOkResponse({ type: SubscriptionResponse })
  cancel(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CancelSubscriptionDto,
    @Req() req: Request,
  ): Promise<SubscriptionResponse> {
    return as(this.subscriptions.cancel(p, dto, clientInfo(req)));
  }

  @Get('invoices')
  @RequirePermission('subscription:manage_own')
  @ApiOkResponse({ type: [InvoiceResponse] })
  invoices(@CurrentPrincipal() p: Principal): Promise<InvoiceResponse[]> {
    return as(this.subscriptions.invoices(p.userId));
  }

  @Get('invoices/:id')
  @RequirePermission('subscription:manage_own')
  @ApiOkResponse({ type: InvoiceResponse })
  invoice(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponse> {
    return as(this.subscriptions.invoice(p.userId, id));
  }
}
