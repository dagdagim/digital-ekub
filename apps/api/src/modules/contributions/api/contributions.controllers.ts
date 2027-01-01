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
import { ethiopianMsisdn, MSISDN } from '../../../common/validation/msisdn';
import { say } from '../../../common/validation/validation.pipe';
import { RoundsService } from '../../ekub/application/rounds.service';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { ObligationStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal, ProxyAllowed, Public } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { ContributionsService } from '../application/contributions.service';

const OBLIGATION_STATUSES = [
  'SCHEDULED',
  'DUE',
  'PROCESSING',
  'SETTLED',
  'OVERDUE',
  'DEFAULTED',
  'WAIVED',
  'CANCELLED',
];
const METHODS = ['CASH', 'MOBILE_MONEY_P2P', 'BANK_TRANSFER', 'OTHER'] as const;
const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;

// ---------------------------------------------------------------- requests

export class ListContributionsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: OBLIGATION_STATUSES })
  @IsOptional()
  @IsIn(OBLIGATION_STATUSES)
  status?: ObligationStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiPropertyOptional({ type: Date })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueBefore?: Date;
}

export class GroupContributionsQuery extends PageQuery {
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  roundNumber?: number;

  @ApiPropertyOptional({ enum: OBLIGATION_STATUSES })
  @IsOptional()
  @IsIn(OBLIGATION_STATUSES)
  status?: ObligationStatus;
}

export class PayContributionDto {
  @ApiProperty({ example: 'SANDBOX' })
  @IsString()
  @Matches(/^[A-Z0-9_]{2,50}$/)
  providerCode!: string;

  @ApiPropertyOptional({ description: 'Wallet MSISDN for a push prompt', example: '+251911234567' })
  @IsOptional()
  @Transform(({ value }) => ethiopianMsisdn(value))
  @Matches(MSISDN, say('Wallet number: the phone number of the wallet, like 0911 234 567'))
  payerAccount?: string;

  @ApiPropertyOptional({ description: 'Web return URL (https)' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  returnUrl?: string;
}

export class OffPlatformDto {
  @ApiPropertyOptional({ enum: METHODS, description: 'CASH for cash; otherwise derived from providerCode' })
  @IsOptional()
  @IsIn(METHODS)
  method?: (typeof METHODS)[number];

  @ApiPropertyOptional({ example: 'TELEBIRR', description: 'TELEBIRR | CBE_BIRR | MPESA_ET | BANK:<code>' })
  @IsOptional()
  @Matches(/^(TELEBIRR|MPESA_ET|CBE_BIRR|BANK:[A-Z0-9_]{2,20})$/)
  providerCode?: string;

  @ApiPropertyOptional({ example: '2500.00', description: 'The amount sent; must equal the amount due' })
  @IsOptional()
  @Matches(/^\d{1,13}\.\d{2}$/)
  amount?: string;

  @ApiProperty({ type: Date })
  @Type(() => Date)
  @IsDate()
  paidAt!: Date;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  externalReference?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  evidenceFileId?: string;
}

export class AttestDto {
  @ApiProperty({ enum: ['CONFIRM', 'DENY'] })
  @IsIn(['CONFIRM', 'DENY'])
  decision!: 'CONFIRM' | 'DENY';

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ minLength: 3, maxLength: 500, description: 'Required to reject; the payer sees it' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}

// ---------------------------------------------------------------- responses

export class ReceivingAccountResponse {
  @ApiProperty({ enum: ['ORGANIZER', 'RECIPIENT', 'COMPANY'] }) owner!: string;
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'TELEBIRR' }) providerCode!: string;
  @ApiProperty({ description: 'Full number: shown only to a member who owes a payment' })
  accountNumber!: string;
  @ApiProperty() accountName!: string;
}

export class CheckerResponse {
  @ApiProperty({
    enum: ['ORGANIZER', 'RECIPIENT', 'PLATFORM', 'MEMBER'],
    description: 'PLATFORM: Digital Ekub staff; MEMBER: another member, when no one else can',
  })
  role!: string;
  @ApiProperty({ nullable: true, type: String, description: 'The person, when it is one' })
  displayName!: string | null;
}

export class SentToResponse {
  @ApiProperty({ example: 'TELEBIRR' }) providerCode!: string;
  @ApiProperty({ example: '+2519****4321' }) accountMasked!: string;
  @ApiProperty() accountName!: string;
}

export class FileUrlResponse {
  @ApiProperty() url!: string;
  @ApiProperty() expiresAt!: Date;
}

export class IdName {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class SettlementSummary {
  @ApiProperty() contributionId!: string;
  @ApiProperty({ enum: ['PENDING_ATTESTATION', 'CONFIRMED', 'REJECTED', 'REVERSED'] }) status!: string;
  @ApiProperty({ enum: ['PROVIDER_VERIFIED', 'PARTNER_VERIFIED', 'MUTUAL_ATTESTATION'] })
  evidenceClass!: string;
  @ApiProperty() paidAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String, description: 'Why it was not accepted' })
  rejectionReason!: string | null;
}

export class PaymentSummary {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
}

export class PaymentOption {
  @ApiProperty() providerCode!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ type: MoneyResponse }) customerFee!: MoneyResponse;
}

export class ObligationResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ type: IdName }) group!: IdName;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ description: 'Which of the round’s payments this is (1 when members pay once a round)' })
  installmentNumber!: number;
  @ApiProperty({ description: 'Payments each member makes in one round' }) paymentsPerRound!: number;
  @ApiProperty({ enum: ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY'], description: 'How often members pay' })
  frequency!: string;
  @ApiProperty({ enum: OBLIGATION_STATUSES }) status!: string;
  @ApiProperty({ type: MoneyResponse }) amountDue!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) lateFeeDue!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) totalDue!: MoneyResponse;
  @ApiProperty({ description: 'When the round starts and this can be paid' }) opensAt!: Date;
  @ApiProperty() dueAt!: Date;
  @ApiProperty() graceEndsAt!: Date;
  @ApiProperty() isLate!: boolean;
  @ApiProperty({ nullable: true, type: Date }) settledAt!: Date | null;
  @ApiProperty({ enum: ['TRACKING', 'PROVIDER_COLLECTED', 'PARTNER_HELD'] }) operatingMode!: string;
  @ApiProperty({ enum: ['RECIPIENT_DIRECT', 'ORGANIZER', 'PLATFORM', 'COMPANY'] }) collector!: string;
  @ApiProperty({
    type: [ReceivingAccountResponse],
    description: 'Where to send the money (own, payable only)',
  })
  receivingAccounts!: ReceivingAccountResponse[];
  @ApiProperty({
    nullable: true,
    type: CheckerResponse,
    description: 'Who checks a payment made outside the app; null when it is the payer’s own share',
  })
  checker!: CheckerResponse | null;
  @ApiProperty({
    description:
      'The payer is the one this money goes to (organizer collecting, or this round’s recipient): ' +
      'it is recorded as paid without proof and without anyone confirming it',
  })
  ownShare!: boolean;
  @ApiProperty({ nullable: true, type: SettlementSummary }) settlement!: SettlementSummary | null;
  @ApiProperty({ nullable: true, type: PaymentSummary }) payment!: PaymentSummary | null;
  @ApiProperty({ type: [PaymentOption] }) paymentOptions!: PaymentOption[];
  @ApiProperty({ type: [String], enum: ['PAY', 'RECORD_OFF_PLATFORM_PAYMENT', 'VIEW_RECEIPT'] })
  allowedActions!: string[];
}

export class ObligationPage {
  @ApiProperty({ type: [ObligationResponse] }) data!: ObligationResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class MemberObligationLine {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() membershipId!: string;
  @ApiProperty() member!: string;
  @ApiProperty({ enum: OBLIGATION_STATUSES }) status!: string;
  @ApiProperty({ type: MoneyResponse }) totalDue!: MoneyResponse;
  @ApiProperty() dueAt!: Date;
  @ApiProperty() isLate!: boolean;
  @ApiProperty({ nullable: true, type: Date }) settledAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) evidenceClass!: string | null;
}

export class MemberObligationPage {
  @ApiProperty({ type: [MemberObligationLine] }) data!: MemberObligationLine[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class NextActionResponse {
  @ApiProperty({ enum: ['REDIRECT', 'USSD_PUSH', 'APP_SWITCH'] }) type!: string;
  @ApiPropertyOptional() url?: string;
  @ApiProperty() instructions!: string;
}

export class PaymentStartedResponse {
  @ApiProperty() paymentId!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: NextActionResponse }) nextAction!: NextActionResponse | null;
  @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
}

export class AttestationLine {
  @ApiProperty({ enum: ['PAYER', 'RECIPIENT', 'ORGANIZER', 'PLATFORM'] }) role!: string;
  @ApiProperty({ enum: ['CONFIRM', 'DENY'] }) decision!: string;
  @ApiProperty() createdAt!: Date;
}

export class ContributionRecordResponse {
  @ApiProperty() id!: string;
  @ApiProperty() obligationId!: string;
  @ApiProperty({ enum: ['PENDING_ATTESTATION', 'CONFIRMED', 'REJECTED', 'REVERSED'] }) status!: string;
  @ApiProperty() evidenceClass!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ nullable: true, type: String }) method!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({ nullable: true, type: String }) rejectionReason!: string | null;
  @ApiProperty() paidAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ type: [String], enum: ['PAYER', 'RECIPIENT', 'ORGANIZER', 'PLATFORM'] }) awaiting!: string[];
  @ApiProperty({ type: [AttestationLine] }) attestations!: AttestationLine[];
}

export class PendingAttestationResponse {
  @ApiProperty() id!: string;
  @ApiProperty() obligationId!: string;
  @ApiProperty({ type: IdName }) group!: IdName;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() payer!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ nullable: true, type: String }) method!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({
    nullable: true,
    type: SentToResponse,
    description: 'The account the payer was shown to send to (yours), masked',
  })
  sentTo!: SentToResponse | null;
  @ApiProperty({ type: [String], description: 'Why to look twice, e.g. REFERENCE_REJECTED_BEFORE' })
  riskFlags!: string[];
  @ApiProperty() paidAt!: Date;
  @ApiProperty() recordedAt!: Date;
  @ApiProperty({ enum: ['RECIPIENT', 'ORGANIZER'] }) attestAs!: string;
}

export class ReceiptResponse {
  @ApiProperty() receiptNumber!: string;
  @ApiProperty({ enum: ['CONTRIBUTION'] }) type!: string;
  @ApiProperty() issuedAt!: Date;
  @ApiProperty({ example: 'Tahsas 4, 2019 · 14:05' }) issuedAtEthiopian!: string;
  @ApiProperty() paidAt!: Date;
  @ApiProperty() paidAtEthiopian!: string;
  @ApiProperty() payer!: string;
  @ApiProperty({ type: IdName }) group!: IdName;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty() evidenceClass!: string;
  @ApiProperty({ nullable: true, type: String }) method!: string | null;
  @ApiProperty({ nullable: true, type: String }) paymentReference!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerReferenceMasked!: string | null;
  @ApiProperty({ nullable: true, type: String }) ledgerTransactionId!: string | null;
  @ApiProperty() verificationPath!: string;
}

export class ReceiptVerificationResponse {
  @ApiProperty() valid!: boolean;
  @ApiProperty({ nullable: true, type: String }) receiptNumber!: string | null;
  @ApiProperty({ nullable: true, type: String }) type!: string | null;
  @ApiProperty({ nullable: true, type: String }) status!: string | null;
  @ApiProperty({ nullable: true, type: MoneyResponse }) amount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: Date }) issuedAt!: Date | null;
}

// ---------------------------------------------------------------- controllers

@ApiTags('contributions')
@ApiBearerAuth()
@Controller('contributions')
export class ContributionsController {
  constructor(
    private readonly contributions: ContributionsService,
    private readonly rounds: RoundsService,
  ) {}

  @Get()
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: ObligationPage })
  async list(@CurrentPrincipal() p: Principal, @Query() q: ListContributionsQuery): Promise<ObligationPage> {
    // The member's rounds already due open now, not at the next daily job.
    await this.rounds.openDueNow({ userId: p.userId });
    return as(
      this.contributions.listMine(p, {
        status: q.status,
        groupId: q.groupId,
        dueBefore: q.dueBefore,
        limit: pageLimit(q),
        cursor: q.cursor,
      }),
    );
  }

  @Get(':id')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: ObligationResponse })
  async get(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ObligationResponse> {
    await this.rounds.openDueNow({ userId: p.userId });
    return as(this.contributions.get(p, id));
  }

  /** Custodial modes: starts a provider collection; amount and fee are computed server-side. */
  @Post(':id/pay')
  @ProxyAllowed()
  @Authenticated()
  @Idempotent()
  @HttpCode(202)
  @RateLimit({ name: 'contribution-pay', limit: 10, windowSeconds: 60, by: 'user' })
  @ApiAcceptedResponse({ type: PaymentStartedResponse })
  pay(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayContributionDto,
    @Req() req: Request,
  ): Promise<PaymentStartedResponse> {
    const key = req.headers['idempotency-key'] as string;
    return as(this.contributions.pay(p, id, dto, key, clientInfo(req)));
  }

  /** TRACKING mode: the payer records a payment made outside the platform. */
  @Post(':id/off-platform')
  @ProxyAllowed()
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'contribution-offplatform', limit: 10, windowSeconds: 60, by: 'user' })
  @ApiCreatedResponse({ type: ContributionRecordResponse })
  offPlatform(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OffPlatformDto,
    @Req() req: Request,
  ): Promise<ContributionRecordResponse> {
    return as(this.contributions.recordOffPlatform(p, id, dto, clientInfo(req)));
  }

  @Get(':id/receipt')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: ReceiptResponse })
  receipt(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptResponse> {
    return as(this.contributions.receipt(p, id));
  }
}

@ApiTags('contributions')
@ApiBearerAuth()
@Controller('contribution-records')
export class ContributionRecordsController {
  constructor(private readonly contributions: ContributionsService) {}

  @Get('pending-attestation')
  @Authenticated()
  @ApiOkResponse({ type: [PendingAttestationResponse] })
  pending(@CurrentPrincipal() p: Principal): Promise<PendingAttestationResponse[]> {
    return as(this.contributions.pendingAttestations(p));
  }

  @Post(':id/attest')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @RateLimit({ name: 'contribution-attest', limit: 30, windowSeconds: 60, by: 'user' })
  @ApiOkResponse({ type: ContributionRecordResponse })
  attest(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttestDto,
    @Req() req: Request,
  ): Promise<ContributionRecordResponse> {
    return as(this.contributions.attest(p, id, dto, clientInfo(req)));
  }

  /** The payment screenshot, for the payer and whoever must confirm it (60-second link, audited). */
  @Get(':id/evidence-url')
  @Authenticated()
  @RateLimit({ name: 'contribution-evidence', limit: 30, windowSeconds: 60, by: 'user' })
  @ApiOkResponse({ type: FileUrlResponse })
  evidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.contributions.evidenceUrl(p, id, clientInfo(req)));
  }

  /**
   * The payment screenshot itself, for the same people, so the confirm screen can show it (the
   * storage link cannot be shown inside the website's pages). Audited like the link.
   */
  @Get(':id/evidence')
  @Authenticated()
  @RateLimit({ name: 'contribution-evidence', limit: 30, windowSeconds: 60, by: 'user' })
  @ApiProduces('image/jpeg', 'image/png', 'application/pdf')
  @ApiOkResponse({ description: 'The screenshot or PDF' })
  async evidenceFile(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.contributions.evidenceFile(p, id, clientInfo(req));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    return new StreamableFile(file.body, {
      type: file.contentType,
      disposition: 'inline',
      length: file.body.length,
    });
  }
}

@ApiTags('contributions')
@ApiBearerAuth()
@Controller('ekubs')
export class GroupContributionsController {
  constructor(private readonly contributions: ContributionsService) {}

  @Get(':id/contributions')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: MemberObligationPage })
  list(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: GroupContributionsQuery,
  ): Promise<MemberObligationPage> {
    return as(
      this.contributions.listForGroup(p, id, {
        roundNumber: q.roundNumber,
        status: q.status,
        limit: pageLimit(q),
        cursor: q.cursor,
      }),
    );
  }
}

/** Public receipt check behind the QR code: validity only. */
@ApiTags('contributions')
@Controller('receipts')
export class ReceiptVerificationController {
  constructor(private readonly contributions: ContributionsService) {}

  @Get('verify/:token')
  @Public()
  @RateLimit({ name: 'receipt-verify', limit: 30, windowSeconds: 60, by: 'ip' })
  @ApiOkResponse({ type: ReceiptVerificationResponse })
  verify(@Param('token') token: string): Promise<ReceiptVerificationResponse> {
    return as(this.contributions.verifyReceipt(token.slice(0, 100)));
  }
}
