import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AuthService } from '../application/auth.service';
import { IssuedTokens, SessionService } from '../application/session.service';
import { StaffAuthService } from '../application/staff-auth.service';
import { StaffOnboardingService } from '../application/staff-onboarding.service';
import type { Principal } from '../domain/principal';
import { AdminApi, Authenticated, CurrentPrincipal, Public } from './decorators';
import {
  RefreshDto,
  StaffLoginDto,
  StaffMeResponse,
  StaffInvitationAcceptDto,
  StaffInvitationLookupDto,
  StaffInvitationPreview,
  StaffSetupDto,
  StaffSetupResponse,
  StaffSignupDto,
  StaffStepUpDto,
  StepUpResponse,
  TokensResponse,
} from './dto';

function body(t: IssuedTokens): TokensResponse {
  return {
    accessToken: t.accessToken,
    accessTokenExpiresAt: t.accessTokenExpiresAt,
    refreshToken: t.refreshToken,
    refreshTokenExpiresAt: t.refreshTokenExpiresAt,
  };
}

/** Staff authentication. Registered only when ADMIN_ROUTES_ENABLED (internal ingress pods). */
@ApiTags('admin-auth')
@AdminApi()
@Controller('admin/auth')
export class StaffAuthController {
  constructor(
    private readonly staffAuth: StaffAuthService,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly onboarding: StaffOnboardingService,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @RateLimit(
    { name: 'staff-login-email', limit: 5, windowSeconds: 900, by: 'body:email' },
    { name: 'staff-login-ip', limit: 20, windowSeconds: 900, by: 'ip' },
  )
  @ApiOkResponse({ type: TokensResponse })
  async login(@Body() dto: StaffLoginDto, @Req() req: Request): Promise<TokensResponse> {
    return body(await this.staffAuth.login(dto, clientInfo(req)));
  }

  /** One-time creation of the first SUPER_ADMIN (needs STAFF_SETUP_TOKEN; closed once one exists). */
  @Post('setup')
  @Public()
  @HttpCode(201)
  @RateLimit({ name: 'staff-setup-ip', limit: 5, windowSeconds: 3600, by: 'ip' })
  @ApiCreatedResponse({ type: StaffSetupResponse })
  setup(@Body() dto: StaffSetupDto, @Req() req: Request): Promise<StaffSetupResponse> {
    return this.staffAuth.setup(dto, clientInfo(req));
  }

  /**
   * Self sign-up: an inactive staff account with no role. It cannot sign in until an
   * administrator approves it with a working role. The authenticator key is shown once.
   */
  @Post('signup')
  @Public()
  @HttpCode(201)
  @RateLimit({ name: 'staff-signup-ip', limit: 3, windowSeconds: 3600, by: 'ip' })
  @ApiCreatedResponse({ type: StaffSetupResponse })
  signup(@Body() dto: StaffSignupDto, @Req() req: Request): Promise<StaffSetupResponse> {
    return this.onboarding.signup(dto, clientInfo(req));
  }

  /** What an invitation link is for (the token travels in the body, never in a URL). */
  @Post('invitation')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'staff-invite-lookup-ip', limit: 20, windowSeconds: 900, by: 'ip' })
  @ApiOkResponse({ type: StaffInvitationPreview })
  invitation(@Body() dto: StaffInvitationLookupDto): Promise<StaffInvitationPreview> {
    return this.onboarding.lookup(dto.token);
  }

  /** Uses an invitation link once: the account works at once with the invited role. */
  @Post('invitation/accept')
  @Public()
  @HttpCode(201)
  @RateLimit({ name: 'staff-invite-accept-ip', limit: 10, windowSeconds: 900, by: 'ip' })
  @ApiCreatedResponse({ type: StaffSetupResponse })
  acceptInvitation(@Body() dto: StaffInvitationAcceptDto, @Req() req: Request): Promise<StaffSetupResponse> {
    return this.onboarding.accept(dto, clientInfo(req));
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'staff-refresh-ip', limit: 30, windowSeconds: 60, by: 'ip' })
  @ApiOkResponse({ type: TokensResponse })
  async refresh(@Body() dto: RefreshDto, @Req() req: Request): Promise<TokensResponse> {
    return body(await this.sessions.refresh(dto.refreshToken, clientInfo(req), ['ADMIN']));
  }

  /** The signed-in staff member, their roles and effective permissions (the portal hides the rest). */
  @Get('me')
  @Authenticated()
  @ApiBearerAuth()
  @ApiOkResponse({ type: StaffMeResponse })
  me(@CurrentPrincipal() principal: Principal): Promise<StaffMeResponse> {
    return this.staffAuth.me(principal);
  }

  @Post('step-up')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'staff-step-up', limit: 5, windowSeconds: 900, by: 'user' })
  @ApiBearerAuth()
  @ApiOkResponse({ type: StepUpResponse })
  stepUp(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: StaffStepUpDto,
    @Req() req: Request,
  ): Promise<StepUpResponse> {
    return this.staffAuth.stepUp(principal, dto.totp, clientInfo(req));
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  async logout(@CurrentPrincipal() principal: Principal, @Req() req: Request): Promise<void> {
    await this.auth.logout(principal, clientInfo(req), false);
  }
}
