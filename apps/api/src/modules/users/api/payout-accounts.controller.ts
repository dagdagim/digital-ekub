import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { PayoutAccountsService } from '../application/payout-accounts.service';
import { AddPayoutAccountDto, PayoutAccountResponse } from './dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/payout-accounts')
export class PayoutAccountsController {
  constructor(private readonly accounts: PayoutAccountsService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: [PayoutAccountResponse] })
  list(@CurrentPrincipal() principal: Principal): Promise<PayoutAccountResponse[]> {
    return this.accounts.list(principal.userId);
  }

  /** `payout_account:manage_own` is flagged requiresStepUp in the catalog. */
  @Post()
  @RequirePermission('payout_account:manage_own')
  @Idempotent()
  @ApiCreatedResponse({ type: PayoutAccountResponse })
  add(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: AddPayoutAccountDto,
    @Req() req: Request,
  ): Promise<PayoutAccountResponse> {
    return this.accounts.add(principal, dto, clientInfo(req));
  }

  @Delete(':id')
  @RequirePermission('payout_account:manage_own')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.accounts.remove(principal, id, clientInfo(req));
  }
}
