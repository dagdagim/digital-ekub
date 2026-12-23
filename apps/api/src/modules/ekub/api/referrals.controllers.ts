import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentPrincipal } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ReferralsService } from '../application/referrals.service';
import { MoneyResponse } from './dto';

export class ReferralProgramme {
  @ApiProperty() enabled!: boolean;
  @ApiProperty({ description: 'A reward for every this many people whose Ekub started' })
  qualifiedPerReward!: number;
  @ApiProperty({ type: MoneyResponse }) rewardAmount!: MoneyResponse;
}

export class ReferralCreditResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) remaining!: MoneyResponse;
  @ApiProperty() reason!: string;
  @ApiProperty() createdAt!: Date;
}

export class ReferralSummaryResponse {
  @ApiProperty({ description: 'Add as ?ref= to a public Ekub link you share' }) code!: string;
  @ApiProperty({ type: ReferralProgramme }) programme!: ReferralProgramme;
  @ApiProperty({ description: 'People who joined an Ekub through you' }) joined!: number;
  @ApiProperty({ description: 'Of those, people whose Ekub has started' }) qualified!: number;
  @ApiProperty({ type: Number, nullable: true, description: 'More people until the next reward' })
  toNextReward!: number | null;
  @ApiProperty({ type: MoneyResponse, description: 'Credit left for your next plan' })
  available!: MoneyResponse;
  @ApiProperty({ type: [ReferralCreditResponse] }) credits!: ReferralCreditResponse[];
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/referrals')
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: ReferralSummaryResponse })
  summary(@CurrentPrincipal() p: Principal): Promise<ReferralSummaryResponse> {
    return this.referrals.summary(p.userId);
  }
}
