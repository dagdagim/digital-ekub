import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { StaffOnboardingService } from '../application/staff-onboarding.service';
import type { Principal } from '../domain/principal';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from './decorators';
import {
  StaffInvitationCreated,
  StaffInvitationList,
  StaffInvitationRevoked,
  StaffInviteDto,
  StaffSignupApproveDto,
  StaffSignupApproved,
  StaffSignupList,
  StaffSignupRejected,
} from './dto';

/**
 * New staff members: one-time invitation links, and self sign-ups waiting for approval.
 * Both give only working roles; a new Super administrator still needs the two-person role grant.
 */
@ApiTags('admin-staff')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/staff')
export class StaffOnboardingController {
  constructor(private readonly onboarding: StaffOnboardingService) {}

  @Get('invitations')
  @RequirePermission('staff:manage')
  @ApiOkResponse({ type: StaffInvitationList })
  invitations(): Promise<StaffInvitationList> {
    return this.onboarding.list();
  }

  @Post('invitations')
  @RequirePermission('staff:manage')
  @RequireStepUp()
  @HttpCode(201)
  @ApiCreatedResponse({ type: StaffInvitationCreated })
  invite(
    @CurrentPrincipal() staff: Principal,
    @Body() dto: StaffInviteDto,
    @Req() req: Request,
  ): Promise<StaffInvitationCreated> {
    return this.onboarding.create(staff, dto, clientInfo(req));
  }

  @Post('invitations/:id/revoke')
  @RequirePermission('staff:manage')
  @RequireStepUp()
  @HttpCode(200)
  @ApiOkResponse({ type: StaffInvitationRevoked })
  revoke(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<StaffInvitationRevoked> {
    return this.onboarding.revoke(staff, id, clientInfo(req));
  }

  @Get('signups')
  @RequirePermission('staff:manage')
  @ApiOkResponse({ type: StaffSignupList })
  signups(): Promise<StaffSignupList> {
    return this.onboarding.listSignups();
  }

  @Post('signups/:id/approve')
  @RequirePermission('staff:manage')
  @RequireStepUp()
  @HttpCode(200)
  @ApiOkResponse({ type: StaffSignupApproved })
  approve(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffSignupApproveDto,
    @Req() req: Request,
  ): Promise<StaffSignupApproved> {
    return this.onboarding.approveSignup(staff, id, dto, clientInfo(req));
  }

  @Post('signups/:id/reject')
  @RequirePermission('staff:manage')
  @RequireStepUp()
  @HttpCode(200)
  @ApiOkResponse({ type: StaffSignupRejected })
  reject(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<StaffSignupRejected> {
    return this.onboarding.rejectSignup(staff, id, clientInfo(req));
  }
}
