import { Global, Module } from '@nestjs/common';
import { PayoutAccountsController } from './api/payout-accounts.controller';
import { UsersController } from './api/users.controller';
import { EntitlementsService } from './application/entitlements.service';
import { PayoutAccountsService } from './application/payout-accounts.service';
import { PhoneChangeService } from './application/phone-change.service';
import { ProfileService } from './application/profile.service';

/** Services with no auth dependencies, shared by the API and the worker. */
@Global()
@Module({
  providers: [PayoutAccountsService, EntitlementsService],
  exports: [PayoutAccountsService, EntitlementsService],
})
export class UsersCoreModule {}

/** Profile, phone change, deletion requests, payout accounts, plan entitlements. */
@Global()
@Module({
  imports: [UsersCoreModule],
  controllers: [UsersController, PayoutAccountsController],
  providers: [ProfileService, PhoneChangeService],
  exports: [ProfileService],
})
export class UsersModule {}
