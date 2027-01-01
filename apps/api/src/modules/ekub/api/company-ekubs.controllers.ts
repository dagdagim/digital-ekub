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
import { IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { AdminApi, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ActivationService } from '../application/activation.service';
import { AdminGroupsService } from '../application/admin-groups.service';
import { ApplicationsService } from '../application/applications.service';
import { GroupsService } from '../application/groups.service';
import {
  AdminGroupDetail,
  ApplicationResponse,
  ApplicationsQuery,
  GoalDto,
  RejectApplicationDto,
  RulesInputDto,
  StaffApplicationPage,
} from './dto';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;

export class CreateCompanyEkubDto {
  @ApiProperty({ minLength: 3, maxLength: 120 })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({
    type: RulesInputDto,
    description:
      'Members pay Digital Ekub, applicants need approval and turns follow approval order: those rule fields are set for you',
  })
  @ValidateNested()
  @Type(() => RulesInputDto)
  rules!: RulesInputDto;

  @ApiPropertyOptional({
    type: GoalDto,
    description: 'Makes this a goal Ekub: what members save for, and each member’s target',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GoalDto)
  goal?: GoalDto;
}

/**
 * Company-run public Ekubs: one admin creates, a second publishes; staff decide applicants (with
 * their KYC level and trust) and start the Ekub once it is full. Payouts go through company payouts.
 */
@ApiTags('admin-company-ekubs')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/company-ekubs')
export class AdminCompanyEkubsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly admin: AdminGroupsService,
    private readonly applications: ApplicationsService,
    private readonly activation: ActivationService,
  ) {}

  @Post()
  @Idempotent()
  @RequirePermission('groups:manage_company')
  @ApiCreatedResponse({ type: AdminGroupDetail })
  async create(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreateCompanyEkubDto,
    @Req() req: Request,
  ): Promise<AdminGroupDetail> {
    const id = await this.groups.createManaged(p, dto, clientInfo(req));
    return as(this.admin.detail(p.userId, id, clientInfo(req)));
  }

  /** A second admin lists it on Discover (the creator cannot). */
  @Post(':id/publish')
  @Idempotent()
  @RequirePermission('groups:manage_company')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminGroupDetail })
  async publish(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<AdminGroupDetail> {
    await this.groups.publishManaged(p, id, clientInfo(req));
    return as(this.admin.detail(p.userId, id, clientInfo(req)));
  }

  /** Everyone waiting to join any company-run Ekub: the staff review queue. */
  @Get('applications')
  @RequirePermission('groups:read')
  @ApiOkResponse({ type: StaffApplicationPage })
  allApplications(@Query() q: ApplicationsQuery): Promise<StaffApplicationPage> {
    return as(this.applications.staffListAll({ status: q.status, limit: pageLimit(q), cursor: q.cursor }));
  }

  @Get(':id/applications')
  @RequirePermission('groups:read')
  @ApiOkResponse({ type: StaffApplicationPage })
  applicationsOf(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ApplicationsQuery,
  ): Promise<StaffApplicationPage> {
    return as(
      this.applications.staffListForGroup(id, { status: q.status, limit: pageLimit(q), cursor: q.cursor }),
    );
  }

  @Post('applications/:applicationId/approve')
  @Idempotent()
  @RequirePermission('groups:manage_company')
  @HttpCode(200)
  @ApiOkResponse({ type: ApplicationResponse })
  approve(
    @CurrentPrincipal() p: Principal,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Req() req: Request,
  ): Promise<ApplicationResponse> {
    return as(this.applications.approve(p, applicationId, clientInfo(req), true));
  }

  @Post('applications/:applicationId/reject')
  @Idempotent()
  @RequirePermission('groups:manage_company')
  @HttpCode(200)
  @ApiOkResponse({ type: ApplicationResponse })
  reject(
    @CurrentPrincipal() p: Principal,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() dto: RejectApplicationDto,
    @Req() req: Request,
  ): Promise<ApplicationResponse> {
    return as(this.applications.reject(p, applicationId, dto, clientInfo(req), true));
  }

  /** Full and every member confirmed: rounds are scheduled and collection begins. */
  @Post(':id/activate')
  @Idempotent()
  @RequirePermission('groups:manage_company')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminGroupDetail })
  async activate(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<AdminGroupDetail> {
    await this.activation.activateManaged(p, id, clientInfo(req));
    return as(this.admin.detail(p.userId, id, clientInfo(req)));
  }
}
