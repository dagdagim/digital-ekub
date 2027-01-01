import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { requireIfMatch } from '../../../common/http/etag';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import {
  AdminApi,
  Authenticated,
  CurrentPrincipal,
  ProxyAllowed,
  RequirePermission,
} from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ActivationService } from '../application/activation.service';
import { AdminGroupsService } from '../application/admin-groups.service';
import { ApplicationsService } from '../application/applications.service';
import { DiscoveryService } from '../application/discovery.service';
import { DrawService } from '../application/draw.service';
import { GroupsService } from '../application/groups.service';
import { InvitationsService } from '../application/invitations.service';
import { MembershipsService } from '../application/memberships.service';
import { RoundsService } from '../application/rounds.service';
import { RuleChangesService } from '../application/rule-changes.service';
import {
  AcceptInvitationDto,
  ActivationResponse,
  AdminGroupDetail,
  AdminGroupPage,
  AdminGroupQueryDto,
  AdminNoteDto,
  AdminReasonDto,
  AnnouncementDto,
  AnnouncementPage,
  AnnouncementResponse,
  ApplicationPage,
  ApplicationResponse,
  ApplicationsQuery,
  ApplyDto,
  CancelGroupDto,
  ChangeRoleDto,
  ConfirmMembershipDto,
  ConsentDto,
  CreatedInvitationResponse,
  CreateGroupDto,
  CreateInvitationDto,
  DiscoveryDetail,
  DiscoveryPage,
  DiscoveryQueryDto,
  EligibilityResponse,
  GroupApplicationPage,
  GroupPage,
  GroupResponse,
  InvitationPreviewResponse,
  InvitationResponse,
  InvitationSecretDto,
  ListGroupsQuery,
  MemberResponse,
  DrawResponse,
  DrawsResponse,
  MembershipResponse,
  PositionsDto,
  PositionsResponse,
  ProposeRuleChangeDto,
  RejectApplicationDto,
  RemoveMemberDto,
  RoundDetailResponse,
  RoundResponse,
  RuleChangeResponse,
  UpdateGroupDto,
  GoalDto,
  GoalProgressResponse,
  AnnounceLiveDrawDto,
  LiveDrawResponse,
  LiveDrawStateResponse,
} from './dto';

/** Service views are structurally typed to the response DTOs. */
type R<T> = Promise<T>;
const as = <T>(p: Promise<unknown>): R<T> => p as R<T>;

// ====================================================================== groups

@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('ekubs')
export class EkubsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly activation: ActivationService,
    private readonly rounds: RoundsService,
  ) {}

  @Post()
  @RequirePermission('ekub:create')
  @Idempotent()
  @RateLimit({ name: 'ekub-create', limit: 10, windowSeconds: 86400, by: 'user' })
  @ApiCreatedResponse({ type: GroupResponse })
  create(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreateGroupDto,
    @Req() req: Request,
  ): R<GroupResponse> {
    return as(this.groups.create(p, dto, clientInfo(req)));
  }

  @Get()
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: GroupPage })
  list(@CurrentPrincipal() p: Principal, @Query() q: ListGroupsQuery): R<GroupPage> {
    return as(
      this.groups.list(p.userId, { role: q.role, status: q.status, limit: pageLimit(q), cursor: q.cursor }),
    );
  }

  @Get(':id')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: GroupResponse })
  async get(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): R<GroupResponse> {
    // A round already due opens now, not at the next daily job, so the page shows it open. This
    // only does what the daily job would do, and reveals nothing; get() then checks access.
    await this.rounds.openDueNow({ groupId: id });
    const view = await this.groups.get(p.userId, id);
    res.setHeader('ETag', view.etag);
    return view as GroupResponse;
  }

  @Patch(':id')
  @Authenticated()
  @ApiHeader({ name: 'If-Match', required: true, description: 'ETag from GET /ekubs/:id' })
  @ApiOkResponse({ type: GroupResponse })
  async update(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateGroupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): R<GroupResponse> {
    const view = await this.groups.update(p, id, requireIfMatch(ifMatch), dto, clientInfo(req));
    res.setHeader('ETag', view.etag);
    return view as GroupResponse;
  }

  @Post(':id/submit')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: GroupResponse })
  submit(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<GroupResponse> {
    return as(this.groups.submit(p, id, clientInfo(req)));
  }

  @Post(':id/positions')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: PositionsResponse })
  positions(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PositionsDto,
    @Req() req: Request,
  ): R<PositionsResponse> {
    return this.groups.assignPositions(p, id, dto, clientInfo(req));
  }

  @Post(':id/activate')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: ActivationResponse })
  activate(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<ActivationResponse> {
    return as(this.activation.activate(p, id, clientInfo(req)));
  }

  @Post(':id/cancel')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: GroupResponse })
  cancel(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelGroupDto,
    @Req() req: Request,
  ): R<GroupResponse> {
    return as(this.groups.cancel(p, id, dto.reason, clientInfo(req)));
  }
}

// ====================================================================== memberships

@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('ekubs/:id')
export class EkubMembersController {
  constructor(
    private readonly memberships: MembershipsService,
    private readonly invitations: InvitationsService,
    private readonly applications: ApplicationsService,
    private readonly ruleChanges: RuleChangesService,
    private readonly rounds: RoundsService,
    private readonly draws: DrawService,
  ) {}

  @Get('draws')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: DrawsResponse })
  drawList(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<DrawsResponse> {
    return this.draws.list(p, id);
  }

  /** RANDOM_DRAW Ekubs: the organizer holds the draw once every place is taken and confirmed. */
  @Post('draws')
  @Authenticated()
  @Idempotent()
  @ApiOkResponse({ type: DrawResponse })
  drawHold(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<DrawResponse> {
    return this.draws.hold(p, id, clientInfo(req));
  }

  /** The live draw members watch together: the latest one, with the server clock. */
  @Get('draws/live')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: LiveDrawStateResponse })
  liveDraw(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): R<LiveDrawStateResponse> {
    return this.draws.live(p, id);
  }

  /** The organizer announces a live draw: the seed's SHA-256 is published now, the seed at the draw. */
  @Post('draws/live')
  @Authenticated()
  @Idempotent()
  @ApiCreatedResponse({ type: LiveDrawResponse })
  announceLiveDraw(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnounceLiveDrawDto,
    @Req() req: Request,
  ): R<LiveDrawResponse> {
    return this.draws.announce(p, id, new Date(dto.startsAt), clientInfo(req));
  }

  /** The organizer calls off an announced live draw before it starts. */
  @Delete('draws/live')
  @Authenticated()
  @ApiOkResponse({ type: LiveDrawResponse })
  cancelLiveDraw(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<LiveDrawResponse> {
    return this.draws.cancelLive(p, id, clientInfo(req));
  }

  @Get('members')
  @Authenticated()
  @ApiOkResponse({ type: [MemberResponse] })
  members(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<MemberResponse[]> {
    return this.memberships.members(p, id);
  }

  @Post('members/me/confirm')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: MembershipResponse })
  confirm(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmMembershipDto,
    @Req() req: Request,
  ): R<MembershipResponse> {
    return this.memberships.confirm(p, id, dto.agreementHash, clientInfo(req));
  }

  @Put('members/me/goal')
  @Authenticated()
  @ApiOperation({ summary: "Set the caller's own goal for this Ekub (Goal Ekub)" })
  @ApiOkResponse({ type: GoalProgressResponse })
  setMyGoal(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GoalDto,
    @Req() req: Request,
  ): R<GoalProgressResponse> {
    return as(this.memberships.setMyGoal(p, id, dto, clientInfo(req)));
  }

  @Delete('members/me/goal')
  @Authenticated()
  @HttpCode(204)
  @ApiOperation({ summary: "Clear the caller's own goal; progress falls back to the group's goal" })
  @ApiNoContentResponse()
  async clearMyGoal(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.memberships.setMyGoal(p, id, null, clientInfo(req));
  }

  @Patch('members/:membershipId')
  @Authenticated()
  @ApiOkResponse({ type: MembershipResponse })
  changeRole(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: ChangeRoleDto,
    @Req() req: Request,
  ): R<MembershipResponse> {
    return this.memberships.changeRole(p, id, membershipId, dto.role, clientInfo(req));
  }

  @Delete('members/:membershipId')
  @Authenticated()
  @Idempotent()
  @HttpCode(204)
  @ApiNoContentResponse()
  remove(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: RemoveMemberDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.memberships.remove(p, id, membershipId, dto, clientInfo(req));
  }

  @Post('exit')
  @Authenticated()
  @Idempotent()
  @HttpCode(204)
  @ApiNoContentResponse()
  exit(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.memberships.exit(p, id, clientInfo(req));
  }

  @Get('announcements')
  @Authenticated()
  @ApiOkResponse({ type: AnnouncementPage })
  announcements(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ): R<AnnouncementPage> {
    return this.memberships.announcements(p, id, { limit: pageLimit(q), cursor: q.cursor });
  }

  @Post('announcements')
  @Authenticated()
  @ApiCreatedResponse({ type: AnnouncementResponse })
  postAnnouncement(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnouncementDto,
    @Req() req: Request,
  ): R<AnnouncementResponse> {
    return this.memberships.postAnnouncement(p, id, dto, clientInfo(req));
  }

  @Post('invitations')
  @Authenticated()
  @Idempotent()
  @RateLimit({ name: 'invitation-create', limit: 50, windowSeconds: 86400, by: 'user' })
  @ApiCreatedResponse({ type: CreatedInvitationResponse })
  invite(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateInvitationDto,
    @Req() req: Request,
  ): R<CreatedInvitationResponse> {
    return as(this.invitations.create(p, id, dto, clientInfo(req)));
  }

  @Get('invitations')
  @Authenticated()
  @ApiOkResponse({ type: [InvitationResponse] })
  invitationsList(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): R<InvitationResponse[]> {
    return as(this.invitations.list(p, id));
  }

  @Post('applications')
  @RequirePermission('application:submit')
  @Idempotent()
  @RateLimit({ name: 'application-submit', limit: 10, windowSeconds: 86400, by: 'user' })
  @ApiCreatedResponse({ type: ApplicationResponse })
  apply(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyDto,
    @Req() req: Request,
  ): R<ApplicationResponse> {
    return this.applications.submit(p, id, dto, clientInfo(req));
  }

  @Get('applications')
  @Authenticated()
  @ApiOkResponse({ type: GroupApplicationPage })
  applicationsList(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ApplicationsQuery,
  ): R<GroupApplicationPage> {
    return this.applications.listForGroup(p, id, { status: q.status, limit: pageLimit(q), cursor: q.cursor });
  }

  @Post('rule-changes')
  @Authenticated()
  @Idempotent()
  @ApiCreatedResponse({ type: RuleChangeResponse })
  propose(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProposeRuleChangeDto,
    @Req() req: Request,
  ): R<RuleChangeResponse> {
    return as(this.ruleChanges.propose(p, id, dto, clientInfo(req)));
  }

  @Get('rule-changes')
  @Authenticated()
  @ApiOkResponse({ type: [RuleChangeResponse] })
  ruleChangesList(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): R<RuleChangeResponse[]> {
    return as(this.ruleChanges.list(p, id));
  }

  @Get('rounds')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: [RoundResponse] })
  roundsList(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<RoundResponse[]> {
    return as(this.rounds.list(p, id));
  }
}

// ====================================================================== invitations

@ApiTags('invitations')
@ApiBearerAuth()
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('preview')
  @Authenticated()
  @HttpCode(200)
  @RateLimit(
    { name: 'invitation-preview-min', limit: 10, windowSeconds: 60, by: 'user' },
    { name: 'invitation-preview-day', limit: 50, windowSeconds: 86400, by: 'user' },
  )
  @ApiOkResponse({ type: InvitationPreviewResponse })
  preview(@CurrentPrincipal() p: Principal, @Body() dto: InvitationSecretDto): R<InvitationPreviewResponse> {
    return as(this.invitations.preview(p, dto));
  }

  @Post('accept')
  @RequirePermission('invitation:accept')
  @Idempotent()
  @RateLimit({ name: 'invitation-accept', limit: 20, windowSeconds: 3600, by: 'user' })
  @ApiCreatedResponse({ type: MembershipResponse })
  accept(
    @CurrentPrincipal() p: Principal,
    @Body() dto: AcceptInvitationDto,
    @Req() req: Request,
  ): R<MembershipResponse> {
    return this.invitations.accept(p, dto, clientInfo(req));
  }

  @Delete(':id')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.invitations.revoke(p, id, clientInfo(req));
  }
}

// ====================================================================== discovery and applications

@ApiTags('discovery')
@ApiBearerAuth()
@Controller('discovery/ekubs')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get()
  @Authenticated()
  @RateLimit({ name: 'discovery', limit: 60, windowSeconds: 60, by: 'user' })
  @ApiOkResponse({ type: DiscoveryPage })
  search(@Query() q: DiscoveryQueryDto): R<DiscoveryPage> {
    return this.discovery.search({ ...q, limit: pageLimit(q) });
  }

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: DiscoveryDetail })
  get(@Param('id', ParseUUIDPipe) id: string): R<DiscoveryDetail> {
    return as(this.discovery.get(id));
  }

  @Get(':id/eligibility')
  @Authenticated()
  @ApiOkResponse({ type: EligibilityResponse })
  eligibility(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): R<EligibilityResponse> {
    return this.discovery.eligibility(p.userId, id);
  }
}

@ApiTags('applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post(':id/approve')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: ApplicationResponse })
  approve(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<ApplicationResponse> {
    return this.applications.approve(p, id, clientInfo(req));
  }

  @Post(':id/reject')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: ApplicationResponse })
  reject(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectApplicationDto,
    @Req() req: Request,
  ): R<ApplicationResponse> {
    return this.applications.reject(p, id, dto, clientInfo(req));
  }

  @Post(':id/withdraw')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: ApplicationResponse })
  withdraw(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<ApplicationResponse> {
    return this.applications.withdraw(p, id, clientInfo(req));
  }
}

@ApiTags('applications')
@ApiBearerAuth()
@Controller('users/me/applications')
export class MyApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: ApplicationPage })
  list(@CurrentPrincipal() p: Principal, @Query() q: PageQuery): R<ApplicationPage> {
    return this.applications.listMine(p, { limit: pageLimit(q), cursor: q.cursor });
  }
}

// ====================================================================== rule changes, rounds

@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('rule-changes')
export class RuleChangesController {
  constructor(private readonly ruleChanges: RuleChangesService) {}

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: RuleChangeResponse })
  get(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<RuleChangeResponse> {
    return as(this.ruleChanges.get(p, id));
  }

  @Post(':id/consent')
  @Authenticated()
  @Idempotent()
  @HttpCode(200)
  @ApiOkResponse({ type: RuleChangeResponse })
  consent(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConsentDto,
    @Req() req: Request,
  ): R<RuleChangeResponse> {
    return as(this.ruleChanges.consent(p, id, dto, clientInfo(req)));
  }
}

@ApiTags('rounds')
@ApiBearerAuth()
@Controller('rounds')
export class RoundsController {
  constructor(private readonly rounds: RoundsService) {}

  @Get(':id')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: RoundDetailResponse })
  get(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): R<RoundDetailResponse> {
    return as(this.rounds.get(p, id));
  }
}

// ====================================================================== admin

@ApiTags('admin-groups')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/groups')
export class AdminGroupsController {
  constructor(private readonly admin: AdminGroupsService) {}

  @Get()
  @RequirePermission('groups:read')
  @ApiOkResponse({ type: AdminGroupPage })
  list(@Query() q: AdminGroupQueryDto): R<AdminGroupPage> {
    return as(this.admin.list({ ...q, limit: pageLimit(q) }));
  }

  @Get(':id')
  @RequirePermission('groups:read')
  @ApiOkResponse({ type: AdminGroupDetail })
  detail(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): R<AdminGroupDetail> {
    return as(this.admin.detail(p.userId, id, clientInfo(req)));
  }

  @Post(':id/verify')
  @RequirePermission('groups:verify')
  @HttpCode(204)
  @ApiNoContentResponse()
  verify(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminNoteDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.verify(p.userId, id, dto.note, clientInfo(req));
  }

  @Post(':id/revoke-verification')
  @RequirePermission('groups:verify')
  @HttpCode(204)
  @ApiNoContentResponse()
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.revokeVerification(p.userId, id, dto.reason, clientInfo(req));
  }

  @Post(':id/suspend')
  @RequirePermission('groups:suspend')
  @HttpCode(204)
  @ApiNoContentResponse()
  suspend(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.suspend(p.userId, id, dto.reason, clientInfo(req));
  }

  @Post(':id/resume')
  @RequirePermission('groups:suspend')
  @HttpCode(204)
  @ApiNoContentResponse()
  resume(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.resume(p.userId, id, dto.reason, clientInfo(req));
  }
}

@ApiTags('admin-groups')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/rounds')
export class AdminRoundsController {
  constructor(private readonly admin: AdminGroupsService) {}

  @Post(':id/suspend')
  @RequirePermission('rounds:suspend')
  @HttpCode(204)
  @ApiNoContentResponse()
  suspend(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.suspendRound(p.userId, id, dto.reason, clientInfo(req));
  }

  @Post(':id/resume')
  @RequirePermission('rounds:suspend')
  @HttpCode(204)
  @ApiNoContentResponse()
  resume(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.admin.resumeRound(p.userId, id, dto.reason, clientInfo(req));
  }
}
