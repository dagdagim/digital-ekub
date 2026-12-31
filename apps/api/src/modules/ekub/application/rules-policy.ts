import { Injectable } from '@nestjs/common';
import type { OperatingMode } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { ADDIS_ABABA_TZ, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { RulesContext } from '../domain/rules';
import { utcToZonedDate } from '../domain/schedule';

/** Configuration-backed limits for rules validation (docs/17 D-21). */
@Injectable()
export class RulesPolicy {
  constructor(
    private readonly config: AppConfigService,
    private readonly clock: Clock,
  ) {}

  /** Business date in Addis Ababa. */
  today(): string {
    return utcToZonedDate(this.clock.now(), ADDIS_ABABA_TZ);
  }

  context(
    operatingMode: OperatingMode,
    maxMembersLimit: number,
    requireFutureStart: boolean,
    companyAccountActive?: boolean,
    maxPotPerRound?: bigint | null,
  ): RulesContext {
    return {
      today: this.today(),
      minAmount: Money.parse(this.config.get('EKUB_MIN_CONTRIBUTION')).santim,
      maxAmount: Money.parse(this.config.get('EKUB_MAX_CONTRIBUTION')).santim,
      maxMembersLimit,
      maxLateFeeBps: this.config.get('EKUB_MAX_LATE_FEE_BPS'),
      operatingMode,
      requireFutureStart,
      companyAccountActive,
      maxPotPerRound,
    };
  }
}
