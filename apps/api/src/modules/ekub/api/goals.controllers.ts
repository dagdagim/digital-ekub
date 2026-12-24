import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentPrincipal } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { GoalsService } from '../application/goals.service';
import { MyGoalsResponse } from './dto';

/** The member's savings goals across their Ekubs (set per Ekub with PUT /ekubs/:id/members/me/goal). */
@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('users/me/goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: MyGoalsResponse })
  mine(@CurrentPrincipal() p: Principal): Promise<MyGoalsResponse> {
    return this.goals.mine(p);
  }
}
