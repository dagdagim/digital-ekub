import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { SwapsService } from '../application/swaps.service';

const STATUSES = [
  'AWAITING_MEMBER',
  'AWAITING_APPROVAL',
  'APPROVED',
  'DECLINED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
] as const;
type Status = (typeof STATUSES)[number];

type R<T> = Promise<T>;
const as = <T>(p: Promise<unknown>): R<T> => p as R<T>;

// ---------------------------------------------------------------- DTOs

export class RequestSwapDto {
  @ApiProperty({ format: 'uuid', description: 'The member with the earlier turn you want' })
  @IsUUID()
  counterpartMembershipId!: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class RespondSwapDto {
  @ApiProperty({ description: 'true to agree to trade turns' }) @IsBoolean() accept!: boolean;
}

export class SwapDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional({ maxLength: 500, description: 'Required to reject; shown to both members' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class SwapsQuery {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: Status;
}

export class SwapParty {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ description: 'Their turn when the swap was asked for' }) position!: number;
}

export class SwapResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty({ enum: STATUSES }) status!: Status;
  @ApiProperty({ type: SwapParty, description: 'The member with the later turn, who asked' })
  requester!: SwapParty;
  @ApiProperty({ type: SwapParty, description: 'The member with the earlier turn' }) counterpart!: SwapParty;
  @ApiProperty({ nullable: true, type: String }) note!: string | null;
  @ApiProperty({ nullable: true, type: String }) decisionNote!: string | null;
  @ApiProperty({ nullable: true, enum: ['ORGANIZER', 'STAFF'] }) decidedBy!: 'ORGANIZER' | 'STAFF' | null;
  @ApiProperty({ enum: ['ORGANIZER', 'STAFF'], description: 'Who approves this swap' }) approver!: string;
  @ApiProperty({ nullable: true, enum: ['REQUESTER', 'COUNTERPART'] }) youAre!: string | null;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
}

export class SwapGroupSummary {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() managedByPlatform!: boolean;
}

export class AdminSwapResponse extends SwapResponse {
  @ApiProperty({ type: SwapGroupSummary }) group!: SwapGroupSummary;
}

// ---------------------------------------------------------------- customer

@ApiTags('swaps')
@ApiBearerAuth()
@Controller()
export class SwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get('ekubs/:id/swaps')
  @Authenticated()
  @ApiOkResponse({ type: [SwapResponse] })
  list(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<SwapResponse[]> {
    return as(this.swaps.list(p, id));
  }

  /** Ask a member with an earlier turn to trade turns with you. */
  @Post('ekubs/:id/swaps')
  @Authenticated()
  @Idempotent()
  @ApiCreatedResponse({ type: SwapResponse })
  request(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestSwapDto,
    @Req() req: Request,
  ): R<SwapResponse> {
    return as(this.swaps.request(p, id, dto, clientInfo(req)));
  }

  @Post('swaps/:id/respond')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: SwapResponse })
  respond(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondSwapDto,
    @Req() req: Request,
  ): R<SwapResponse> {
    return as(this.swaps.respond(p, id, dto.accept, clientInfo(req)));
  }

  @Post('swaps/:id/cancel')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: SwapResponse })
  cancel(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<SwapResponse> {
    return as(this.swaps.cancel(p, id, clientInfo(req)));
  }

  /** The organizer approves or rejects a swap both members agreed to. */
  @Post('swaps/:id/decision')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: SwapResponse })
  decide(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SwapDecisionDto,
    @Req() req: Request,
  ): R<SwapResponse> {
    return as(this.swaps.organizerDecide(p, id, dto, clientInfo(req)));
  }
}

// ---------------------------------------------------------------- staff

@ApiTags('admin-groups')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/swaps')
export class AdminSwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get()
  @RequirePermission('groups:read')
  @ApiOkResponse({ type: [AdminSwapResponse] })
  list(@Query() q: SwapsQuery): R<AdminSwapResponse[]> {
    return as(this.swaps.staffList(q.status));
  }

  @Post(':id/decision')
  @RequirePermission('groups:manage_turns')
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: AdminSwapResponse })
  decide(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SwapDecisionDto,
    @Req() req: Request,
  ): R<AdminSwapResponse> {
    return as(this.swaps.staffDecide(p, id, dto, clientInfo(req)));
  }
}
