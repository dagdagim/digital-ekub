import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { ActorType, LedgerBook, UserKind, UserStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  Allow,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { AdminConfigService } from '../application/admin-config.service';
import { AdminUsersService } from '../application/admin-users.service';
import { AuditLogsService } from '../application/audit-logs.service';
import { ADMIN_REPORTS, AdminReport, ReportsService } from '../application/reports.service';

const CODE = /^[A-Z0-9_]{2,64}$/;

// ---------------------------------------------------------------- users

class UserQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Exact phone number (any accepted format)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({
    enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED', 'DELETION_REQUESTED', 'DELETED'],
  })
  @IsOptional()
  @IsIn(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED', 'DELETION_REQUESTED', 'DELETED'])
  status?: UserStatus;

  @ApiPropertyOptional({ enum: ['CUSTOMER', 'STAFF'] })
  @IsOptional()
  @IsIn(['CUSTOMER', 'STAFF'])
  kind?: UserKind;
}

class UnmaskQuery {
  @ApiPropertyOptional({ description: 'Return unmasked personal data (users:read_pii, audited)' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  unmask?: boolean;
}

class SuspendDto {
  @ApiProperty({ example: 'FRAUD_SUSPECTED' }) @Matches(CODE) reasonCode!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

class RoleChangeDto {
  @ApiProperty({ example: 'SUPPORT_AGENT' }) @Matches(CODE) roleKey!: string;
  @ApiProperty({ enum: ['GRANT', 'REVOKE'] }) @IsIn(['GRANT', 'REVOKE']) action!: 'GRANT' | 'REVOKE';

  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

@ApiTags('admin-users')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @RequirePermission('users:read')
  list(@Query() q: UserQuery) {
    return this.users.list({ ...q, limit: pageLimit(q) });
  }

  @Get(':id')
  @RequirePermission('users:read')
  get(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: UnmaskQuery,
    @Req() req: Request,
  ) {
    return this.users.get(staff, id, q.unmask === true, clientInfo(req));
  }

  @Post(':id/suspend')
  @RequirePermission('users:suspend')
  @RequireStepUp()
  @HttpCode(200)
  suspend(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
    @Req() req: Request,
  ) {
    return this.users.suspend(staff, id, dto, clientInfo(req));
  }

  @Post(':id/reinstate')
  @RequirePermission('users:suspend')
  @RequireStepUp()
  @HttpCode(200)
  reinstate(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
    @Req() req: Request,
  ) {
    return this.users.reinstate(staff, id, dto, clientInfo(req));
  }

  /** Creates a ROLE_GRANT approval; a second admin with roles:approve executes it. */
  @Post(':id/roles')
  @RequirePermission('roles:request_grant')
  @RequireStepUp()
  @Idempotent()
  @HttpCode(202)
  requestRole(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RoleChangeDto,
    @Req() req: Request,
  ) {
    return this.users.requestRoleChange(staff, id, dto, clientInfo(req));
  }
}

// ---------------------------------------------------------------- config

class ConfigChangeDto {
  @ApiProperty({ description: 'New value; validated against the key schema' })
  @Allow()
  value!: unknown;

  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;

  @ApiPropertyOptional({ description: 'Version read before the change (optimistic concurrency)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedVersion?: number;
}

@ApiTags('admin-config')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/config')
export class AdminConfigController {
  constructor(private readonly config: AdminConfigService) {}

  @Get()
  @RequirePermission('config:read')
  list() {
    return this.config.list();
  }

  /** Non-sensitive keys apply at once (APPLIED); sensitive ones return PENDING_APPROVAL with the request id. */
  @Put(':key')
  @RequirePermission('config:request_change')
  @RequireStepUp()
  @HttpCode(200)
  change(
    @CurrentPrincipal() staff: Principal,
    @Param('key') key: string,
    @Body() dto: ConfigChangeDto,
    @Req() req: Request,
  ) {
    return this.config.change(staff, key, dto, clientInfo(req));
  }
}

// ---------------------------------------------------------------- audit

class AuditQueryDto {
  @ApiPropertyOptional({ description: 'Last id of the previous page' })
  @IsOptional()
  @Matches(/^\d{1,19}$/)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) actorId?: string;
  @ApiPropertyOptional({ enum: ['CUSTOMER', 'STAFF', 'SYSTEM', 'PROVIDER'] })
  @IsOptional()
  @IsIn(['CUSTOMER', 'STAFF', 'SYSTEM', 'PROVIDER'])
  actorType?: ActorType;

  @ApiPropertyOptional({ description: 'Exact action, or a family ending in "." (e.g. "payout.")' })
  @IsOptional()
  @Matches(/^[a-z_.]{2,80}$/)
  action?: string;

  @ApiPropertyOptional() @IsOptional() @Matches(/^[a-z_]{2,40}$/) resourceType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) resourceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() to?: string;
}

@ApiTags('admin-audit')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/audit-logs')
export class AdminAuditLogsController {
  constructor(private readonly logs: AuditLogsService) {}

  @Get()
  @RequirePermission('audit:read')
  list(@Query() q: AuditQueryDto) {
    return this.logs.list({
      ...q,
      from: q.from ? new Date(q.from) : undefined,
      to: q.to ? new Date(q.to) : undefined,
      limit: q.limit ?? 50,
    });
  }
}

// ---------------------------------------------------------------- reports

class AdminReportDto {
  @ApiProperty({ enum: ADMIN_REPORTS }) @IsIn([...ADMIN_REPORTS]) type!: AdminReport;
  @ApiPropertyOptional({ description: 'Inclusive start (required except TRIAL_BALANCE)' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({ description: 'Exclusive end; for TRIAL_BALANCE the as-of instant' })
  @IsOptional()
  @IsISO8601()
  to?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;

  @ApiPropertyOptional({ enum: ['CUSTODY', 'TRACKING'] })
  @IsOptional()
  @IsIn(['CUSTODY', 'TRACKING'])
  book?: LedgerBook;
}

@ApiTags('admin-reports')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @RequirePermission('reports:generate')
  @HttpCode(202)
  request(@CurrentPrincipal() staff: Principal, @Body() dto: AdminReportDto, @Req() req: Request) {
    return this.reports.requestAdmin(staff, dto, clientInfo(req));
  }

  @Get(':id')
  @RequirePermission('reports:generate')
  get(@CurrentPrincipal() staff: Principal, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.reports.get(staff, id, 'ADMIN', clientInfo(req));
  }
}
