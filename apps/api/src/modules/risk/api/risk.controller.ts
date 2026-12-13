import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { RiskEventStatus, RiskSeverity } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { RiskService } from '../application/risk.service';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const STATUSES = ['OPEN', 'ACKNOWLEDGED', 'ACTIONED', 'DISMISSED'];

class RiskQuery extends PageQuery {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: RiskEventStatus;
  @ApiPropertyOptional({ enum: SEVERITIES }) @IsOptional() @IsIn(SEVERITIES) severity?: RiskSeverity;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z_]{2,64}$/) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  blocking?: boolean;
}

class ReviewDto {
  @ApiProperty({
    enum: ['ACKNOWLEDGED', 'ACTIONED', 'DISMISSED'],
    description: 'ACTIONED/DISMISSED release a hold',
  })
  @IsIn(['ACKNOWLEDGED', 'ACTIONED', 'DISMISSED'])
  status!: 'ACKNOWLEDGED' | 'ACTIONED' | 'DISMISSED';

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  note!: string;
}

class HoldDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectUserId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;

  @ApiProperty({ enum: SEVERITIES })
  @IsIn(SEVERITIES)
  severity!: RiskSeverity;

  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

@ApiTags('admin-risk')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/risk-events')
export class AdminRiskController {
  constructor(private readonly risk: RiskService) {}

  @Get()
  @RequirePermission('risk:read')
  list(@Query() q: RiskQuery) {
    return this.risk.list({ ...q, limit: pageLimit(q) });
  }

  @Get(':id')
  @RequirePermission('risk:read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.risk.get(id);
  }

  /** Manual hold on a user or group (blocks payouts until released). */
  @Post()
  @RequirePermission('risk:action')
  @RequireStepUp()
  hold(@CurrentPrincipal() staff: Principal, @Body() dto: HoldDto, @Req() req: Request) {
    return this.risk.placeHold(staff, dto, clientInfo(req));
  }

  @Patch(':id')
  @RequirePermission('risk:action')
  @RequireStepUp()
  review(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
    @Req() req: Request,
  ) {
    return this.risk.review(staff, id, dto, clientInfo(req));
  }
}
