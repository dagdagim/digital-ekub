import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RateLimitGuard } from '../../common/rate-limit/rate-limit';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './api/auth.controller';
import { AuthGuard, PermissionGuard, StepUpGuard } from './api/guards';
import { StaffAuthController } from './api/staff-auth.controller';
import { StaffOnboardingController } from './api/staff-onboarding.controller';
import { AuthService } from './application/auth.service';
import { OtpService } from './application/otp.service';
import { SecretHasher } from './application/pin.service';
import { SessionService } from './application/session.service';
import { StaffAuthService } from './application/staff-auth.service';
import { StaffOnboardingService } from './application/staff-onboarding.service';
import { TokenService } from './application/token.service';

@Module({})
export class AuthModule {
  /**
   * Global guards run in this order: authenticate → rate limit → permission → step-up.
   * `admin` registers the staff controllers (internal ingress pods only).
   */
  static register(opts: { admin: boolean }): DynamicModule {
    return {
      module: AuthModule,
      // Global: other modules reuse OTP and session services without re-registering the guards.
      global: true,
      imports: [NotificationsModule],
      controllers: opts.admin
        ? [AuthController, StaffAuthController, StaffOnboardingController]
        : [AuthController],
      providers: [
        TokenService,
        SecretHasher,
        OtpService,
        SessionService,
        AuthService,
        StaffAuthService,
        StaffOnboardingService,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
        { provide: APP_GUARD, useClass: StepUpGuard },
      ],
      exports: [TokenService, SecretHasher, SessionService, OtpService],
    };
  }
}
