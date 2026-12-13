import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { AuthService } from '../application/auth.service';
import { IssuedTokens, SessionService } from '../application/session.service';
import type { Principal } from '../domain/principal';
import { Authenticated, CurrentPrincipal, Public, RequireStepUp } from './decorators';
import {
  AuthResponse,
  ChallengeResponse,
  CompleteRegistrationDto,
  ContinuationDto,
  ContinuationResponse,
  DeviceResponse,
  LoginChallengeResponse,
  LoginDto,
  PinResetCompleteDto,
  PinResetStartDto,
  RefreshDto,
  RegisterDto,
  SessionResponse,
  StepUpDto,
  StepUpResponse,
  TokensResponse,
  VerifyOtpDto,
} from './dto';

const HOUR = 3600;

function tokensBody(t: IssuedTokens): TokensResponse {
  return {
    accessToken: t.accessToken,
    accessTokenExpiresAt: t.accessTokenExpiresAt,
    refreshToken: t.refreshToken,
    refreshTokenExpiresAt: t.refreshTokenExpiresAt,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register')
  @Public()
  @HttpCode(202)
  @RateLimit(
    { name: 'register-phone', limit: 3, windowSeconds: HOUR, by: 'body:phone' },
    { name: 'register-ip', limit: 10, windowSeconds: HOUR, by: 'ip' },
  )
  @ApiAcceptedResponse({ type: ChallengeResponse })
  register(@Body() dto: RegisterDto, @Req() req: Request): Promise<ChallengeResponse> {
    return this.auth.startRegistration(dto, clientInfo(req));
  }

  @Post('verify-otp')
  @Public()
  @HttpCode(200)
  @RateLimit(
    { name: 'otp-challenge', limit: 10, windowSeconds: 900, by: 'body:challengeId' },
    { name: 'otp-ip', limit: 30, windowSeconds: HOUR, by: 'ip' },
  )
  @ApiOkResponse({ type: ContinuationResponse })
  verifyOtp(@Body() dto: VerifyOtpDto): Promise<ContinuationResponse> {
    return this.auth.verifyOtp(dto.challengeId, dto.code);
  }

  @Post('register/complete')
  @Public()
  @HttpCode(201)
  @RateLimit({ name: 'register-complete-ip', limit: 10, windowSeconds: HOUR, by: 'ip' })
  @ApiOkResponse({ type: AuthResponse })
  async completeRegistration(
    @Body() dto: CompleteRegistrationDto,
    @Req() req: Request,
  ): Promise<AuthResponse> {
    const { tokens, user } = await this.auth.completeRegistration(dto, clientInfo(req));
    return { tokens: tokensBody(tokens), user };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @RateLimit(
    { name: 'login-phone', limit: 5, windowSeconds: 900, by: 'body:phone' },
    { name: 'login-ip', limit: 20, windowSeconds: 900, by: 'ip' },
  )
  @ApiOkResponse({ type: AuthResponse, description: 'Trusted device' })
  @ApiAcceptedResponse({
    type: LoginChallengeResponse,
    description: 'New device: verify OTP, then POST /auth/login/device-verified',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse | LoginChallengeResponse> {
    const result = await this.auth.login(dto, clientInfo(req));
    if (result.kind === 'DEVICE_VERIFICATION_REQUIRED') {
      res.status(202);
      return { ...result.challenge, reason: 'NEW_DEVICE' };
    }
    return { tokens: tokensBody(result.tokens), user: result.user };
  }

  @Post('login/device-verified')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'device-verified-ip', limit: 10, windowSeconds: 900, by: 'ip' })
  @ApiOkResponse({ type: AuthResponse })
  async deviceVerified(@Body() dto: ContinuationDto, @Req() req: Request): Promise<AuthResponse> {
    const { tokens, user } = await this.auth.completeDeviceVerification(
      dto.continuationToken,
      clientInfo(req),
    );
    return { tokens: tokensBody(tokens), user };
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'refresh-ip', limit: 60, windowSeconds: 60, by: 'ip' })
  @ApiOkResponse({ type: TokensResponse })
  async refresh(@Body() dto: RefreshDto, @Req() req: Request): Promise<TokensResponse> {
    return tokensBody(await this.sessions.refresh(dto.refreshToken, clientInfo(req), ['APP', 'WEB']));
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  async logout(@CurrentPrincipal() principal: Principal, @Req() req: Request): Promise<void> {
    await this.auth.logout(principal, clientInfo(req), false);
  }

  @Post('logout-all')
  @Authenticated()
  @RequireStepUp()
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Revokes every session except the current one' })
  async logoutAll(@CurrentPrincipal() principal: Principal, @Req() req: Request): Promise<void> {
    await this.auth.logout(principal, clientInfo(req), true);
  }

  @Post('step-up')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'step-up-user', limit: 5, windowSeconds: 900, by: 'user' })
  @ApiBearerAuth()
  @ApiOkResponse({ type: StepUpResponse })
  stepUp(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: StepUpDto,
    @Req() req: Request,
  ): Promise<StepUpResponse> {
    return this.auth.stepUp(principal, dto.pin, clientInfo(req));
  }

  @Post('pin/reset')
  @Public()
  @HttpCode(202)
  @RateLimit(
    { name: 'pin-reset-phone', limit: 3, windowSeconds: HOUR, by: 'body:phone' },
    { name: 'pin-reset-ip', limit: 10, windowSeconds: HOUR, by: 'ip' },
  )
  @ApiAcceptedResponse({ type: ChallengeResponse })
  pinResetStart(@Body() dto: PinResetStartDto, @Req() req: Request): Promise<ChallengeResponse> {
    return this.auth.startPinReset(dto.phone, clientInfo(req));
  }

  @Post('pin/reset/complete')
  @Public()
  @HttpCode(204)
  @RateLimit({ name: 'pin-reset-complete-ip', limit: 10, windowSeconds: HOUR, by: 'ip' })
  @ApiNoContentResponse({ description: 'PIN changed; all sessions revoked' })
  async pinResetComplete(@Body() dto: PinResetCompleteDto, @Req() req: Request): Promise<void> {
    await this.auth.completePinReset(dto, clientInfo(req));
  }

  @Get('sessions')
  @Authenticated()
  @ApiBearerAuth()
  @ApiOkResponse({ type: SessionResponse, isArray: true })
  async sessionsList(@CurrentPrincipal() principal: Principal): Promise<{ data: SessionResponse[] }> {
    return { data: await this.auth.listSessions(principal) };
  }

  @Delete('sessions/:id')
  @Authenticated()
  @RequireStepUp()
  @HttpCode(204)
  @ApiBearerAuth()
  async sessionRevoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.auth.revokeSession(principal, id, clientInfo(req));
  }

  @Get('devices')
  @Authenticated()
  @ApiBearerAuth()
  @ApiOkResponse({ type: DeviceResponse, isArray: true })
  async devicesList(@CurrentPrincipal() principal: Principal): Promise<{ data: DeviceResponse[] }> {
    return { data: await this.auth.listDevices(principal) };
  }

  @Delete('devices/:id')
  @Authenticated()
  @RequireStepUp()
  @HttpCode(204)
  @ApiBearerAuth()
  async deviceRevoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.auth.revokeDevice(principal, id, clientInfo(req));
  }
}
