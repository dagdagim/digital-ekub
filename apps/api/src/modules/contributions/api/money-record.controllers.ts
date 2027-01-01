import { Controller, Get, Param, ParseUUIDPipe, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import {
  AdminApi,
  Authenticated,
  CurrentPrincipal,
  ProxyAllowed,
  RequirePermission,
} from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { RoundsService } from '../../ekub/application/rounds.service';
import { MoneyRecordService } from '../application/money-record.service';
import { FileUrlResponse, SentToResponse } from './contributions.controllers';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;

const RECORD_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED', 'REVERSED'];
const POT_STATUSES = ['WAITING', 'SENT', 'CONFIRMED', 'REJECTED', 'FAILED'];

// ---------------------------------------------------------------- responses

export class RecordPersonResponse {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
}

export class ConfirmedByResponse {
  @ApiProperty({
    enum: ['ORGANIZER', 'RECIPIENT', 'PLATFORM', 'OWN_SHARE', 'PROVIDER'],
    description:
      'PLATFORM: Digital Ekub staff; OWN_SHARE: the collector’s own share, nobody else asked; PROVIDER: paid in the app',
  })
  role!: string;
  @ApiProperty({ nullable: true, type: String }) displayName!: string | null;
}

export class MemberPaymentRecord {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ description: 'Which of the round’s payments (1 when members pay once a round)' })
  installmentNumber!: number;
  @ApiProperty({ type: RecordPersonResponse }) payer!: RecordPersonResponse;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty() paidAt!: Date;
  @ApiProperty() recordedAt!: Date;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'IN_APP, CASH, MOBILE_MONEY_P2P, BANK_TRANSFER, OTHER',
  })
  method!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Shown to the one who collects the money and to the payer',
  })
  externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({ description: 'The caller may open the screenshot (contribution-records/{id}/evidence)' })
  canOpenEvidence!: boolean;
  @ApiProperty({ type: SentToResponse, nullable: true }) sentTo!: SentToResponse | null;
  @ApiProperty({ enum: RECORD_STATUSES }) status!: string;
  @ApiProperty({ type: ConfirmedByResponse, nullable: true }) confirmedBy!: ConfirmedByResponse | null;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) rejectionReason!: string | null;
}

export class PotPayoutRecord {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({
    enum: ['HANDOVER', 'DIRECT'],
    description: 'HANDOVER: the collector sent the pot; DIRECT: members paid the receiver themselves',
  })
  kind!: string;
  @ApiProperty({ nullable: true, type: String }) receiver!: string | null;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ enum: POT_STATUSES }) status!: string;
  @ApiProperty() requestedAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) sentAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty() canOpenEvidence!: boolean;
  @ApiProperty({ nullable: true, type: Date }) receiverConfirmedAt!: Date | null;
}

export class MoneyRecordGroup {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() operatingMode!: string;
  @ApiProperty({ enum: ['ORGANIZER', 'COMPANY', 'RECIPIENT_DIRECT'] }) collector!: string;
  @ApiProperty() frequency!: string;
  @ApiProperty({ description: 'Payments each member makes before the pot goes out' })
  paymentsPerRound!: number;
}

export class MoneyRecordResponse {
  @ApiProperty({ type: MoneyRecordGroup }) group!: MoneyRecordGroup;
  @ApiProperty() isOrganizer!: boolean;
  @ApiProperty({ type: [MemberPaymentRecord], description: 'Newest first' }) payments!: MemberPaymentRecord[];
  @ApiProperty({ type: [PotPayoutRecord], description: 'Newest round first' }) payouts!: PotPayoutRecord[];
}

export class SheetRound {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() status!: string;
  @ApiProperty() opensAt!: Date;
  @ApiProperty() dueAt!: Date;
  @ApiProperty() graceEndsAt!: Date;
  @ApiProperty({ nullable: true, type: String }) receiver!: string | null;
  @ApiProperty({ type: MoneyResponse }) expected!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'Confirmed payments only' }) confirmed!: MoneyResponse;
}

export class SheetMember {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ nullable: true, type: Number }) position!: number | null;
  @ApiProperty() status!: string;
}

export class SheetCell {
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ description: 'Which of the round’s payments this box is' }) installmentNumber!: number;
  @ApiProperty() membershipId!: string;
  @ApiProperty() obligationId!: string;
  @ApiProperty({ enum: ['PAID', 'CHECKING', 'LATE', 'DUE', 'UPCOMING', 'EXCUSED', 'REJECTED'] })
  state!: string;
  @ApiProperty({ description: 'This payment’s own deadline' }) dueAt!: Date;
  @ApiProperty({ type: MoneyResponse }) amountDue!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, nullable: true }) amount!: MoneyResponse | null;
  @ApiProperty({ nullable: true, type: Date }) paidAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty({ nullable: true, type: String }) contributionId!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({ type: ConfirmedByResponse, nullable: true }) confirmedBy!: ConfirmedByResponse | null;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) rejectionReason!: string | null;
}

export class SheetGroup {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() collector!: string;
  @ApiProperty() frequency!: string;
  @ApiProperty({ description: 'Payments each member makes before the pot goes out: boxes under each round' })
  paymentsPerRound!: number;
}

export class PaymentSheetResponse {
  @ApiProperty({ type: SheetGroup }) group!: SheetGroup;
  @ApiProperty({ nullable: true, type: Number, description: 'The round being collected now' })
  currentRound!: number | null;
  @ApiProperty({ type: [SheetRound] }) rounds!: SheetRound[];
  @ApiProperty({ type: [SheetMember] }) members!: SheetMember[];
  @ApiProperty({ type: [SheetCell] }) cells!: SheetCell[];
}

// ---------------------------------------------------------------- staff

class StaffRecordQueryDto extends PageQuery {
  @ApiPropertyOptional({ description: 'One Ekub by id' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiPropertyOptional({ description: 'Ekub name contains' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ekub?: string;

  @ApiPropertyOptional({ description: 'Member name or phone digits' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  member?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'From (inclusive)' })
  @IsOptional()
  @Transform(({ value }) => (value ? new Date(value as string) : undefined))
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'Until (inclusive)' })
  @IsOptional()
  @Transform(({ value }) => (value ? new Date(value as string) : undefined))
  @IsDate()
  to?: Date;
}

export class StaffPaymentsQuery extends StaffRecordQueryDto {
  @ApiPropertyOptional({ enum: RECORD_STATUSES })
  @IsOptional()
  @IsIn(RECORD_STATUSES)
  status?: string;
}

export class StaffPayoutsQuery extends StaffRecordQueryDto {
  @ApiPropertyOptional({ enum: POT_STATUSES })
  @IsOptional()
  @IsIn(POT_STATUSES)
  status?: string;
}

export class StaffPaymentRecord {
  @ApiProperty() id!: string;
  @ApiProperty() ekub!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() installmentNumber!: number;
  @ApiProperty() payer!: string;
  @ApiProperty({ nullable: true, type: String }) payerPhone!: string | null;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty() paidAt!: Date;
  @ApiProperty() recordedAt!: Date;
  @ApiProperty({ nullable: true, type: String }) method!: string | null;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({ enum: RECORD_STATUSES }) status!: string;
  @ApiProperty({ type: ConfirmedByResponse, nullable: true }) confirmedBy!: ConfirmedByResponse | null;
  @ApiProperty({ nullable: true, type: Date }) confirmedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) rejectionReason!: string | null;
}

export class StaffPaymentPage {
  @ApiProperty({ type: [StaffPaymentRecord] }) data!: StaffPaymentRecord[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class StaffPayoutRecord extends PotPayoutRecord {
  @ApiProperty() ekub!: string;
  @ApiProperty() groupId!: string;
}

export class StaffPayoutPage {
  @ApiProperty({ type: [StaffPayoutRecord] }) data!: StaffPayoutRecord[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

// ---------------------------------------------------------------- controllers

@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('ekubs/:id')
export class MoneyRecordController {
  constructor(
    private readonly record: MoneyRecordService,
    private readonly rounds: RoundsService,
  ) {}

  /** Every member payment and, apart, every pot handed over, for this Ekub's members. */
  @Get('money-record')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: MoneyRecordResponse })
  async moneyRecord(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MoneyRecordResponse> {
    await this.rounds.openDueNow({ groupId: id });
    return as(this.record.forGroup(p, id));
  }

  /** The organizer's sheet: a row per member, a box per round for the Ekub's whole life. */
  @Get('payment-sheet')
  @Authenticated()
  @ApiOkResponse({ type: PaymentSheetResponse })
  async paymentSheet(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentSheetResponse> {
    await this.rounds.openDueNow({ groupId: id });
    return as(this.record.sheet(p, id));
  }

  /** A pot payout's screenshot, for the organizer and the receiver (60-second link, audited). */
  @Get('money-record/payouts/:payoutId/evidence-url')
  @Authenticated()
  @ApiOkResponse({ type: FileUrlResponse })
  payoutEvidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('payoutId', ParseUUIDPipe) payoutId: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.record.payoutEvidenceUrl(p, id, payoutId, clientInfo(req)));
  }
}

@ApiTags('admin-money-record')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/money-record')
export class AdminMoneyRecordController {
  constructor(private readonly record: MoneyRecordService) {}

  @Get('payments')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: StaffPaymentPage })
  payments(@Query() q: StaffPaymentsQuery): Promise<StaffPaymentPage> {
    return as(this.record.staffPayments({ ...q, limit: pageLimit(q) }));
  }

  @Get('payouts')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: StaffPayoutPage })
  payouts(@Query() q: StaffPayoutsQuery): Promise<StaffPayoutPage> {
    return as(this.record.staffPayouts({ ...q, limit: pageLimit(q) }));
  }

  /** 60-second link to a payment's screenshot; every view is written to the audit log. */
  @Get('payments/:id/evidence-url')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: FileUrlResponse })
  paymentEvidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.record.staffPaymentEvidence(p.userId, id, clientInfo(req)));
  }

  @Get('payouts/:id/evidence-url')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: FileUrlResponse })
  payoutEvidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.record.staffPayoutEvidence(p.userId, id, clientInfo(req)));
  }
}
