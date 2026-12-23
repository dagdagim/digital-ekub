import { Body, Controller, Delete, Get, Headers, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { requireIfMatch } from '../../../common/http/etag';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal, ProxyAllowed, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { PhoneChangeService } from '../application/phone-change.service';
import { ProfileService } from '../application/profile.service';
import {
  DeletionRequestResponse,
  MeResponse,
  PhoneChangeChallengeResponse,
  PhoneChangeConfirmDto,
  PhoneChangeDto,
  UpdateMeDto,
} from './dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly phoneChange: PhoneChangeService,
  ) {}

  @Get('me')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: MeResponse })
  async me(
    @CurrentPrincipal() principal: Principal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const me = await this.profiles.me(principal.userId);
    res.setHeader('ETag', me.etag);
    return me;
  }

  @Patch('me')
  @Authenticated()
  @ApiHeader({ name: 'If-Match', required: true, description: 'ETag from GET /users/me' })
  @ApiOkResponse({ type: MeResponse })
  async update(
    @CurrentPrincipal() principal: Principal,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateMeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const me = await this.profiles.update(principal, requireIfMatch(ifMatch), dto, clientInfo(req));
    res.setHeader('ETag', me.etag);
    return me;
  }

  @Post('me/phone-change')
  @Authenticated()
  @RequireStepUp()
  @HttpCode(202)
  @RateLimit({ name: 'phone-change', limit: 3, windowSeconds: 3600, by: 'user' })
  @ApiAcceptedResponse({ type: PhoneChangeChallengeResponse })
  startPhoneChange(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: PhoneChangeDto,
    @Req() req: Request,
  ): Promise<PhoneChangeChallengeResponse> {
    return this.phoneChange.start(principal, dto.newPhone, clientInfo(req));
  }

  @Post('me/phone-change/confirm')
  @Authenticated()
  @HttpCode(204)
  @RateLimit({ name: 'phone-change-confirm', limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiNoContentResponse()
  async confirmPhoneChange(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: PhoneChangeConfirmDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.phoneChange.confirm(principal, dto.challengeId, dto.code, clientInfo(req));
  }

  @Post('me/deletion-request')
  @Authenticated()
  @RequireStepUp()
  @HttpCode(202)
  @ApiAcceptedResponse({ type: DeletionRequestResponse })
  requestDeletion(
    @CurrentPrincipal() principal: Principal,
    @Req() req: Request,
  ): Promise<DeletionRequestResponse> {
    return this.profiles.requestDeletion(principal, clientInfo(req));
  }

  @Delete('me/deletion-request')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async cancelDeletion(@CurrentPrincipal() principal: Principal, @Req() req: Request): Promise<void> {
    await this.profiles.cancelDeletion(principal, clientInfo(req));
  }
}
