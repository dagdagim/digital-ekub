import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { DisputeCategory, DisputePriority, DisputeStatus, NoteVisibility } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { DisputesService } from '../application/disputes.service';

const CATEGORIES = [
  'PAYMENT_NOT_RECORDED',
  'INCORRECT_AMOUNT',
  'PAYOUT_NOT_RECEIVED',
  'UNAUTHORISED_TRANSACTION',
  'ORGANIZER_MISCONDUCT',
  'MEMBER_DEFAULT',
  'REFUND_REQUEST',
  'ACCOUNT_ACCESS',
  'OTHER',
];
const STATUSES = [
  'OPEN',
  'ASSIGNED',
  'AWAITING_INFO',
  'UNDER_REVIEW',
  'ESCALATED',
  'RESOLVED',
  'REJECTED',
  'CLOSED',
];
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
const MONEY = /^\d{1,13}\.\d{2}$/;
const CODE = /^[A-Z0-9_]{2,64}$/;

class OpenDisputeDto {
  @ApiProperty({ enum: CATEGORIES })
  @IsIn(CATEGORIES)
  category!: DisputeCategory;

  @ApiProperty({ minLength: 10, maxLength: 5000 })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() roundId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contributionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() payoutId?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 10 })
  @IsOptional()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  evidenceFileIds?: string[];
}

class DisputeListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: DisputeStatus;
}

class EvidenceDto {
  @ApiProperty() @IsUUID() fileId!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

class MessageDto {
  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}

@ApiTags('disputes')
@ApiBearerAuth()
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Post()
  @RequirePermission('dispute:open')
  @Idempotent()
  @RateLimit({ name: 'dispute-open', limit: 10, windowSeconds: 3600, by: 'user' })
  open(@CurrentPrincipal() principal: Principal, @Body() dto: OpenDisputeDto, @Req() req: Request) {
    return this.disputes.open(principal, dto, clientInfo(req));
  }

  @Get()
  @RequirePermission('dispute:open')
  list(@CurrentPrincipal() principal: Principal, @Query() q: DisputeListQuery) {
    return this.disputes.listMine(principal, { status: q.status, cursor: q.cursor, limit: pageLimit(q) });
  }

  @Get(':id')
  @RequirePermission('dispute:open')
  get(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.disputes.get(principal, id);
  }

  @Post(':id/evidence')
  @RequirePermission('dispute:open')
  addEvidence(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EvidenceDto,
    @Req() req: Request,
  ) {
    return this.disputes.addEvidence(principal, id, dto, clientInfo(req));
  }

  @Post(':id/messages')
  @RequirePermission('dispute:open')
  @RateLimit({ name: 'dispute-message', limit: 30, windowSeconds: 3600, by: 'user' })
  addMessage(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MessageDto,
    @Req() req: Request,
  ) {
    return this.disputes.addMessage(principal, id, dto.body, clientInfo(req));
  }

  @Post(':id/withdraw')
  @RequirePermission('dispute:open')
  @HttpCode(200)
  withdraw(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.disputes.withdraw(principal, id, clientInfo(req));
  }
}

// ---------------------------------------------------------------- staff

class AdminDisputeQuery extends PageQuery {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: DisputeStatus;
  @ApiPropertyOptional({ enum: PRIORITIES }) @IsOptional() @IsIn(PRIORITIES) priority?: DisputePriority;
  @ApiPropertyOptional({ enum: CATEGORIES }) @IsOptional() @IsIn(CATEGORIES) category?: DisputeCategory;
  @ApiPropertyOptional() @IsOptional() @IsUUID() assigneeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;

  @ApiPropertyOptional({ description: 'Only open disputes past their SLA' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  overdue?: boolean;
}

class AssignDto {
  @ApiPropertyOptional({ description: 'Defaults to the caller' })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;
}

class DisputeNoteDto {
  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;

  @ApiProperty({ enum: ['INTERNAL', 'PARTICIPANTS'] })
  @IsIn(['INTERNAL', 'PARTICIPANTS'])
  visibility!: NoteVisibility;

  @ApiPropertyOptional({ description: 'Ask the parties for information (status AWAITING_INFO)' })
  @IsOptional()
  @IsBoolean()
  requestInfo?: boolean;
}

class ReasonDto {
  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

class BlockPayoutDto extends ReasonDto {
  @ApiProperty({ description: 'true blocks payouts of the group/round, false lifts the block' })
  @IsBoolean()
  blocked!: boolean;
}

class RefundActionDto {
  @ApiPropertyOptional({ description: 'Defaults to the payment the dispute is about' })
  @IsOptional()
  @IsUUID()
  paymentId?: string;

  @ApiProperty({ example: '500.00' }) @Matches(MONEY) amount!: string;
  @ApiProperty({ example: 'DISPUTE_UPHELD' }) @Matches(CODE) reasonCode!: string;
}

class ResolveDto {
  @ApiProperty({ enum: ['RESOLVED', 'REJECTED'] })
  @IsIn(['RESOLVED', 'REJECTED'])
  outcome!: 'RESOLVED' | 'REJECTED';

  @ApiProperty({ example: 'PAYMENT_CONFIRMED' }) @Matches(CODE) resolutionCode!: string;

  @ApiProperty({ description: 'Shown to the parties', minLength: 10, maxLength: 5000 })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  summary!: string;

  @ApiPropertyOptional({
    type: RefundActionDto,
    description: 'Creates a refund request for a second approver',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => RefundActionDto)
  refund?: RefundActionDto;

  @ApiPropertyOptional({ enum: ['CONFIRM_PAID', 'VOID'], description: 'For a disputed off-platform payout' })
  @IsOptional()
  @IsIn(['CONFIRM_PAID', 'VOID'])
  payoutAction?: 'CONFIRM_PAID' | 'VOID';
}

@ApiTags('admin-disputes')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/disputes')
export class AdminDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  @RequirePermission('disputes:read')
  list(@Query() q: AdminDisputeQuery) {
    return this.disputes.adminList({ ...q, limit: pageLimit(q) });
  }

  @Get(':id')
  @RequirePermission('disputes:read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.disputes.adminGet(id);
  }

  @Get(':id/evidence/:evidenceId/view-url')
  @RequirePermission('disputes:read')
  evidenceUrl(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Req() req: Request,
  ) {
    return this.disputes.evidenceUrl(staff, id, evidenceId, clientInfo(req));
  }

  @Post(':id/assign')
  @RequirePermission('disputes:manage')
  @HttpCode(200)
  assign(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDto,
    @Req() req: Request,
  ) {
    return this.disputes.assign(staff, id, dto.assigneeId, clientInfo(req));
  }

  @Post(':id/notes')
  @RequirePermission('disputes:manage')
  addNote(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisputeNoteDto,
    @Req() req: Request,
  ) {
    return this.disputes.addNote(staff, id, dto, clientInfo(req));
  }

  @Post(':id/escalate')
  @RequirePermission('disputes:manage')
  @HttpCode(200)
  escalate(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @Req() req: Request,
  ) {
    return this.disputes.escalate(staff, id, dto.reason, clientInfo(req));
  }

  @Post(':id/resolve')
  @RequirePermission('disputes:resolve')
  @RequireStepUp()
  @Idempotent()
  @HttpCode(200)
  resolve(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDto,
    @Req() req: Request,
  ) {
    return this.disputes.resolve(staff, id, dto, clientInfo(req));
  }

  @Post(':id/block-payout')
  @RequirePermission('disputes:block_payout')
  @RequireStepUp()
  @HttpCode(200)
  blockPayout(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BlockPayoutDto,
    @Req() req: Request,
  ) {
    return this.disputes.blockPayout(staff, id, dto.blocked, dto.reason, clientInfo(req));
  }
}
