import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ProxiesService, Relationship, RELATIONSHIPS } from '../application/proxies.service';

export class RequestProxyDto {
  @ApiProperty({ description: "The member's phone number" })
  @IsString()
  @MaxLength(20)
  memberPhone!: string;

  @ApiProperty({ enum: RELATIONSHIPS })
  @IsIn(RELATIONSHIPS)
  relationship!: Relationship;
}

export class ConfirmProxyDto {
  @ApiProperty()
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ description: 'The code the member received by SMS' })
  @Matches(/^\d{6}$/)
  code!: string;
}

export class RevokeProxyByStaffDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class StaffProxyQuery {
  @ApiPropertyOptional({ format: 'uuid', description: 'Member or helper. Empty: the newest 50.' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class ProxyPerson {
  @ApiProperty() userId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) phoneMasked!: string | null;
}

export class ProxyRelationshipResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['PENDING_CONSENT', 'ACTIVE', 'REVOKED'] }) status!: string;
  @ApiProperty({ enum: RELATIONSHIPS }) relationship!: string;
  @ApiProperty({ type: ProxyPerson }) member!: ProxyPerson;
  @ApiProperty({ type: ProxyPerson }) proxy!: ProxyPerson;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) consentedAt!: Date | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true }) revokedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class ProxyRequestResponse {
  @ApiProperty({ description: 'Use with the code to confirm' }) id!: string;
  @ApiProperty({ enum: ['PENDING_CONSENT'] }) status!: string;
  @ApiProperty() challengeId!: string;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() resendAvailableAt!: Date;
}

export class MyProxiesResponse {
  @ApiProperty({ type: [ProxyRelationshipResponse], description: 'Members I help' })
  helping!: ProxyRelationshipResponse[];
  @ApiProperty({ type: [ProxyRelationshipResponse], description: 'People who help me' })
  helpedBy!: ProxyRelationshipResponse[];
}

/**
 * Helping a relative: ask (the member gets an SMS code), confirm with that code, then act for the
 * member by sending `X-On-Behalf-Of: <member user id>` on the routes that allow it.
 */
@ApiTags('proxies')
@ApiBearerAuth()
@Controller('proxies')
export class ProxiesController {
  constructor(private readonly proxies: ProxiesService) {}

  @Post()
  @Authenticated()
  @Idempotent()
  @HttpCode(201)
  @RateLimit({ name: 'proxy-request-user', limit: 5, windowSeconds: 3600, by: 'user' })
  @ApiOkResponse({ type: ProxyRequestResponse })
  request(
    @CurrentPrincipal() p: Principal,
    @Body() dto: RequestProxyDto,
    @Req() req: Request,
  ): Promise<ProxyRequestResponse> {
    return this.proxies.request(p, dto, clientInfo(req));
  }

  @Post(':id/confirm')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'proxy-confirm-user', limit: 10, windowSeconds: 900, by: 'user' })
  @ApiOkResponse({ type: ProxyRelationshipResponse })
  confirm(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmProxyDto,
    @Req() req: Request,
  ): Promise<ProxyRelationshipResponse> {
    return this.proxies.confirm(p, id, dto, clientInfo(req));
  }

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: MyProxiesResponse })
  list(@CurrentPrincipal() p: Principal): Promise<MyProxiesResponse> {
    return this.proxies.list(p);
  }

  @Post(':id/revoke')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: ProxyRelationshipResponse })
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<ProxyRelationshipResponse> {
    return this.proxies.revoke(p, id, clientInfo(req));
  }
}

@ApiTags('admin-proxies')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/proxies')
export class AdminProxiesController {
  constructor(private readonly proxies: ProxiesService) {}

  @Get()
  @RequirePermission('users:read')
  @ApiOkResponse({ type: [ProxyRelationshipResponse] })
  list(@Query() q: StaffProxyQuery): Promise<ProxyRelationshipResponse[]> {
    return this.proxies.staffList(q.userId);
  }

  /** `users:suspend` needs a fresh TOTP (step-up). */
  @Post(':id/revoke')
  @RequirePermission('users:suspend')
  @HttpCode(200)
  @ApiOkResponse({ type: ProxyRelationshipResponse })
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeProxyByStaffDto,
    @Req() req: Request,
  ): Promise<ProxyRelationshipResponse> {
    return this.proxies.staffRevoke(p.userId, id, dto.reason, clientInfo(req));
  }
}
