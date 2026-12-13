import { Injectable } from '@nestjs/common';
import type { Locale, SessionAudience, User } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone, PhoneNumber } from '../../../common/phone/phone-number';
import { addMinutes, addSeconds, Clock } from '../../../common/time/clock';
import { PermissionService } from '../../access-control/application/permission.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../domain/principal';
import { ChallengeIssued, DeviceInfo, OtpService } from './otp.service';
import { assertStrongPin, SecretHasher } from './pin.service';
import { IssuedTokens, SessionService } from './session.service';

export interface UserSummary {
  id: string;
  phoneMasked: string | null;
  status: User['status'];
  kycLevel: User['kycLevel'];
  preferredLocale: Locale;
}

export type LoginResult =
  | { kind: 'TOKENS'; tokens: IssuedTokens; user: UserSummary }
  | { kind: 'DEVICE_VERIFICATION_REQUIRED'; challenge: ChallengeIssued };

const MAX_LOCK_MINUTES = 24 * 60;

/** Customer authentication flows. See docs/05 §2 and docs/10 §2. */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly otp: OtpService,
    private readonly hasher: SecretHasher,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly permissions: PermissionService,
  ) {}

  // ---------------------------------------------------------------- registration

  async startRegistration(
    input: { phone: string; locale?: Locale; device: DeviceInfo },
    client: ClientInfo,
  ): Promise<ChallengeIssued> {
    const phone = this.parsePhone(input.phone);
    const locale = input.locale ?? 'am';
    const existing = await this.prisma.user.findUnique({
      where: { phoneE164: phone.e164 },
      select: { id: true },
    });
    // Same response either way (no account enumeration). Existing owners get an informational SMS, no code.
    return this.otp.issue(
      { purpose: 'REGISTRATION', phoneE164: phone.e164, userId: null, locale, device: input.device },
      { ip: client.ip, deliver: !existing, alternateTemplate: existing ? 'ALREADY_REGISTERED' : undefined },
    );
  }

  verifyOtp(challengeId: string, code: string) {
    return this.otp.verify(challengeId, code);
  }

  async completeRegistration(
    input: {
      continuationToken: string;
      pin: string;
      acceptedTermsVersion: string;
      acceptedPrivacyVersion: string;
    },
    client: ClientInfo,
  ): Promise<{ tokens: IssuedTokens; user: UserSummary }> {
    await this.otp.peekContinuation(input.continuationToken, 'REGISTRATION');
    if (
      input.acceptedTermsVersion !== this.config.get('CURRENT_TERMS_VERSION') ||
      input.acceptedPrivacyVersion !== this.config.get('CURRENT_PRIVACY_VERSION')
    ) {
      throw new AppError('TERMS_VERSION_OUTDATED', undefined, {
        currentTermsVersion: this.config.get('CURRENT_TERMS_VERSION'),
        currentPrivacyVersion: this.config.get('CURRENT_PRIVACY_VERSION'),
      });
    }
    assertStrongPin(input.pin);
    const pinHash = await this.hasher.hash(input.pin);
    const ctx = await this.otp.consumeContinuation(input.continuationToken, 'REGISTRATION');
    if (!ctx.device) throw new AppError('CONTINUATION_TOKEN_INVALID');
    const device = ctx.device;
    const now = this.clock.now();

    try {
      const result = await this.prisma.inTransaction(async (tx) => {
        const customerRole = await tx.role.findUniqueOrThrow({
          where: { key: 'CUSTOMER' },
          select: { id: true },
        });
        const user = await tx.user.create({
          data: {
            kind: 'CUSTOMER',
            phoneE164: ctx.phoneE164,
            status: 'ACTIVE',
            kycLevel: 'L0_PHONE',
            preferredLocale: ctx.locale,
            phoneVerifiedAt: now,
            termsVersion: input.acceptedTermsVersion,
            privacyVersion: input.acceptedPrivacyVersion,
            termsAcceptedAt: now,
            lastLoginAt: now,
            credential: { create: { pinHash, pinSetAt: now } },
            roles: { create: { roleId: customerRole.id } },
          },
        });
        const dev = await this.upsertTrustedDevice(tx, user.id, device, now);
        const tokens = await this.sessions.create(tx, {
          userId: user.id,
          kind: 'CUSTOMER',
          audience: audienceFor(device),
          deviceId: dev.id,
          client,
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: user.id,
          action: 'auth.register',
          resourceType: 'user',
          resourceId: user.id,
          outcome: 'SUCCESS',
          changes: { termsVersion: input.acceptedTermsVersion, privacyVersion: input.acceptedPrivacyVersion },
          ...clientAudit(client),
        });
        await this.outbox.add(tx, {
          aggregateType: 'user',
          aggregateId: user.id,
          eventType: 'user.registered',
          payload: { userId: user.id, locale: user.preferredLocale },
        });
        return { tokens, user: summarise(user) };
      });
      return result;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new AppError('PHONE_ALREADY_REGISTERED');
      }
      throw e;
    }
  }

  // ---------------------------------------------------------------- login

  async login(
    input: { phone: string; pin: string; device: DeviceInfo },
    client: ClientInfo,
  ): Promise<LoginResult> {
    const phone = this.parsePhone(input.phone);
    const user = await this.prisma.user.findUnique({
      where: { phoneE164: phone.e164 },
      include: { credential: true },
    });
    if (!user || user.kind !== 'CUSTOMER' || !user.credential?.pinHash) {
      await this.hasher.verify(null, input.pin); // equalise timing
      throw new AppError('INVALID_CREDENTIALS');
    }

    await this.verifyPinOrCountFailure(user.id, user.credential, input.pin, client, 'auth.login');

    if (user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');
    if (user.status === 'LOCKED') throw new AppError('ACCOUNT_LOCKED');
    if (user.status !== 'ACTIVE' && user.status !== 'DELETION_REQUESTED')
      throw new AppError('INVALID_CREDENTIALS');

    const device = await this.prisma.device.findUnique({
      where: { userId_installationId: { userId: user.id, installationId: input.device.installationId } },
    });
    if (!device?.trustedAt || device.revokedAt) {
      const challenge = await this.otp.issue(
        {
          purpose: 'LOGIN_NEW_DEVICE',
          phoneE164: phone.e164,
          userId: user.id,
          locale: user.preferredLocale,
          device: input.device,
        },
        { ip: client.ip, deliver: true },
      );
      return { kind: 'DEVICE_VERIFICATION_REQUIRED', challenge };
    }

    const now = this.clock.now();
    const tokens = await this.prisma.inTransaction(async (tx) => {
      await tx.device.update({
        where: { id: device.id },
        data: { lastSeenAt: now, appVersion: input.device.appVersion, osVersion: input.device.osVersion },
      });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      const issued = await this.sessions.create(tx, {
        userId: user.id,
        kind: 'CUSTOMER',
        audience: audienceFor(input.device),
        deviceId: device.id,
        client,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'auth.login',
        resourceType: 'session',
        resourceId: issued.sessionId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return issued;
    });
    return { kind: 'TOKENS', tokens, user: summarise(user) };
  }

  /** Second step of a new-device login: OTP already verified, continuation token presented. */
  async completeDeviceVerification(
    continuationToken: string,
    client: ClientInfo,
  ): Promise<{ tokens: IssuedTokens; user: UserSummary }> {
    const ctx = await this.otp.consumeContinuation(continuationToken, 'LOGIN_NEW_DEVICE');
    if (!ctx.userId || !ctx.device) throw new AppError('CONTINUATION_TOKEN_INVALID');
    const device = ctx.device;
    const user = await this.prisma.user.findUnique({ where: { id: ctx.userId } });
    if (!user || user.phoneE164 !== ctx.phoneE164) throw new AppError('CONTINUATION_TOKEN_INVALID');
    if (user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');
    if (user.status !== 'ACTIVE' && user.status !== 'DELETION_REQUESTED')
      throw new AppError('INVALID_CREDENTIALS');

    const now = this.clock.now();
    const tokens = await this.prisma.inTransaction(async (tx) => {
      const dev = await this.upsertTrustedDevice(tx, user.id, device, now);
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      const issued = await this.sessions.create(tx, {
        userId: user.id,
        kind: 'CUSTOMER',
        audience: audienceFor(device),
        deviceId: dev.id,
        client,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'auth.device_trusted',
        resourceType: 'device',
        resourceId: dev.id,
        outcome: 'SUCCESS',
        changes: {
          platform: device.platform,
          payoutHoldHours: this.config.get('NEW_DEVICE_PAYOUT_HOLD_HOURS'),
        },
        ...clientAudit(client),
      });
      await this.outbox.add(tx, {
        aggregateType: 'user',
        aggregateId: user.id,
        eventType: 'security.alert',
        payload: { userId: user.id, template: 'SECURITY_NEW_DEVICE' },
      });
      return issued;
    });
    return { tokens, user: summarise(user) };
  }

  // ---------------------------------------------------------------- step-up, logout

  async stepUp(principal: Principal, pin: string, client: ClientInfo): Promise<{ stepUpExpiresAt: Date }> {
    const credential = await this.prisma.userCredential.findUnique({ where: { userId: principal.userId } });
    if (!credential?.pinHash) throw new AppError('INVALID_CREDENTIALS');
    await this.verifyPinOrCountFailure(principal.userId, credential, pin, client, 'auth.step_up');
    const now = this.clock.now();
    await this.prisma.session.update({ where: { id: principal.sessionId }, data: { stepUpAt: now } });
    return { stepUpExpiresAt: addSeconds(now, this.config.get('STEP_UP_TTL_SECONDS')) };
  }

  async logout(principal: Principal, client: ClientInfo, all: boolean): Promise<void> {
    const ids = all
      ? await this.sessions.activeSessionIds(principal.userId, principal.sessionId)
      : [principal.sessionId];
    await this.prisma.inTransaction(async (tx) => {
      await this.sessions.revoke(tx, { sessionIds: ids }, all ? 'LOGOUT_ALL' : 'LOGOUT');
      await this.audit.record(tx, {
        actorType: principal.kind === 'STAFF' ? 'STAFF' : 'CUSTOMER',
        actorId: principal.userId,
        action: all ? 'auth.logout_all' : 'auth.logout',
        resourceType: 'session',
        resourceId: principal.sessionId,
        outcome: 'SUCCESS',
        changes: { revokedSessions: ids.length },
        ...clientAudit(client),
      });
    });
    await this.sessions.denylist(ids);
  }

  // ---------------------------------------------------------------- PIN reset

  async startPinReset(phoneInput: string, client: ClientInfo): Promise<ChallengeIssued> {
    const phone = this.parsePhone(phoneInput);
    const user = await this.prisma.user.findUnique({
      where: { phoneE164: phone.e164 },
      select: { id: true, kind: true, status: true, preferredLocale: true },
    });
    const eligible =
      !!user &&
      user.kind === 'CUSTOMER' &&
      (user.status === 'ACTIVE' || user.status === 'DELETION_REQUESTED');
    return this.otp.issue(
      {
        purpose: 'PIN_RESET',
        phoneE164: phone.e164,
        userId: eligible ? user.id : null,
        locale: user?.preferredLocale ?? 'am',
        device: null,
      },
      { ip: client.ip, deliver: eligible },
    );
  }

  async completePinReset(
    input: { continuationToken: string; newPin: string },
    client: ClientInfo,
  ): Promise<void> {
    await this.otp.peekContinuation(input.continuationToken, 'PIN_RESET');
    assertStrongPin(input.newPin);
    const pinHash = await this.hasher.hash(input.newPin);
    const ctx = await this.otp.consumeContinuation(input.continuationToken, 'PIN_RESET');
    if (!ctx.userId) throw new AppError('CONTINUATION_TOKEN_INVALID');
    const userId = ctx.userId;
    // TODO(Phase 3): for KYC L2 users also require DOB + last 4 ID digits (docs/05 §2).
    const ids = await this.sessions.activeSessionIds(userId);
    await this.prisma.inTransaction(async (tx) => {
      await tx.userCredential.update({
        where: { userId },
        data: { pinHash, pinSetAt: this.clock.now(), failedPinAttempts: 0, pinLockedUntil: null },
      });
      await this.sessions.revoke(tx, { sessionIds: ids }, 'PIN_RESET');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: userId,
        action: 'auth.pin_reset',
        resourceType: 'user',
        resourceId: userId,
        outcome: 'SUCCESS',
        changes: { revokedSessions: ids.length },
        ...clientAudit(client),
      });
      await this.outbox.add(tx, {
        aggregateType: 'user',
        aggregateId: userId,
        eventType: 'security.alert',
        payload: { userId, template: 'SECURITY_PIN_CHANGED' },
      });
    });
    await this.sessions.denylist(ids);
  }

  // ---------------------------------------------------------------- sessions & devices

  async listSessions(principal: Principal) {
    const rows = await this.prisma.session.findMany({
      where: { userId: principal.userId, revokedAt: null, absoluteExpiresAt: { gt: this.clock.now() } },
      orderBy: { lastUsedAt: 'desc' },
      include: { device: { select: { platform: true, model: true } } },
    });
    return rows.map((s) => ({
      id: s.id,
      audience: s.audience,
      platform: s.device?.platform ?? null,
      deviceModel: s.device?.model ?? null,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      current: s.id === principal.sessionId,
    }));
  }

  async revokeSession(principal: Principal, sessionId: string, client: ClientInfo): Promise<void> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId: principal.userId },
    });
    if (!session) throw new AppError('NOT_FOUND');
    await this.prisma.inTransaction(async (tx) => {
      await this.sessions.revoke(tx, { sessionIds: [sessionId] }, 'USER_REVOKED');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'auth.session_revoke',
        resourceType: 'session',
        resourceId: sessionId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
    await this.sessions.denylist([sessionId]);
  }

  async listDevices(principal: Principal) {
    const rows = await this.prisma.device.findMany({
      where: { userId: principal.userId, revokedAt: null },
      orderBy: { lastSeenAt: 'desc' },
    });
    const current = await this.prisma.session.findUnique({
      where: { id: principal.sessionId },
      select: { deviceId: true },
    });
    return rows.map((d) => ({
      id: d.id,
      platform: d.platform,
      model: d.model,
      appVersion: d.appVersion,
      trusted: !!d.trustedAt,
      trustedAt: d.trustedAt,
      lastSeenAt: d.lastSeenAt,
      current: d.id === current?.deviceId,
    }));
  }

  async revokeDevice(principal: Principal, deviceId: string, client: ClientInfo): Promise<void> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId: principal.userId, revokedAt: null },
    });
    if (!device) throw new AppError('NOT_FOUND');
    const sessions = await this.prisma.session.findMany({
      where: { deviceId, revokedAt: null },
      select: { id: true },
    });
    const ids = sessions.map((s) => s.id);
    await this.prisma.inTransaction(async (tx) => {
      await tx.device.update({
        where: { id: deviceId },
        data: { revokedAt: this.clock.now(), trustedAt: null, fcmToken: null },
      });
      await this.sessions.revoke(tx, { sessionIds: ids }, 'DEVICE_REVOKED');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'auth.device_revoke',
        resourceType: 'device',
        resourceId: deviceId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
    await this.sessions.denylist(ids);
  }

  // ---------------------------------------------------------------- helpers

  private parsePhone(input: string): PhoneNumber {
    return PhoneNumber.parse(input, this.config.get('PHONE_ALLOWED_PREFIXES'));
  }

  /**
   * Verifies the PIN. Wrong PINs increment the counter; every PIN_MAX_ATTEMPTS
   * failures lock the account with exponential back-off and send a security SMS.
   */
  private async verifyPinOrCountFailure(
    userId: string,
    credential: { pinHash: string | null; failedPinAttempts: number; pinLockedUntil: Date | null },
    pin: string,
    client: ClientInfo,
    action: string,
  ): Promise<void> {
    const now = this.clock.now();
    if (credential.pinLockedUntil && credential.pinLockedUntil > now) {
      throw new AppError('ACCOUNT_LOCKED', undefined, { retryAt: credential.pinLockedUntil.toISOString() });
    }
    const ok =
      typeof pin === 'string' && /^\d{6}$/.test(pin) && (await this.hasher.verify(credential.pinHash, pin));
    if (ok) {
      if (credential.failedPinAttempts > 0 || credential.pinLockedUntil) {
        await this.prisma.userCredential.update({
          where: { userId },
          data: { failedPinAttempts: 0, pinLockedUntil: null },
        });
      }
      return;
    }

    const max = this.config.get('PIN_MAX_ATTEMPTS');
    const lockedUntil = await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.userCredential.update({
        where: { userId },
        data: { failedPinAttempts: { increment: 1 } },
        select: { failedPinAttempts: true },
      });
      let until: Date | null = null;
      if (updated.failedPinAttempts % max === 0) {
        const level = updated.failedPinAttempts / max;
        const minutes = Math.min(this.config.get('PIN_LOCK_MINUTES') * 2 ** (level - 1), MAX_LOCK_MINUTES);
        until = addMinutes(now, minutes);
        await tx.userCredential.update({ where: { userId }, data: { pinLockedUntil: until } });
        await this.outbox.add(tx, {
          aggregateType: 'user',
          aggregateId: userId,
          eventType: 'security.alert',
          payload: { userId, template: 'SECURITY_ACCOUNT_LOCKED' },
        });
      }
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: userId,
        action,
        resourceType: 'user',
        resourceId: userId,
        outcome: 'DENIED',
        reason: until ? 'INVALID_PIN_LOCKED' : 'INVALID_PIN',
        ...clientAudit(client),
      });
      return until;
    });
    if (lockedUntil) throw new AppError('ACCOUNT_LOCKED', undefined, { retryAt: lockedUntil.toISOString() });
    throw new AppError('INVALID_CREDENTIALS');
  }

  private upsertTrustedDevice(tx: Tx, userId: string, device: DeviceInfo, now: Date) {
    const data = {
      platform: device.platform,
      model: device.model ?? null,
      osVersion: device.osVersion ?? null,
      appVersion: device.appVersion ?? null,
      trustedAt: now,
      lastSeenAt: now,
      revokedAt: null,
    };
    return tx.device.upsert({
      where: { userId_installationId: { userId, installationId: device.installationId } },
      create: { userId, installationId: device.installationId, ...data },
      update: data,
    });
  }

  /** Exposed for GET /users/me. */
  async roleKeys(userId: string): Promise<string[]> {
    return this.permissions.roleKeysOf(userId);
  }
}

export function summarise(
  user: Pick<User, 'id' | 'phoneE164' | 'status' | 'kycLevel' | 'preferredLocale'>,
): UserSummary {
  return {
    id: user.id,
    phoneMasked: user.phoneE164 ? maskPhone(user.phoneE164) : null,
    status: user.status,
    kycLevel: user.kycLevel,
    preferredLocale: user.preferredLocale,
  };
}

function audienceFor(device: DeviceInfo): SessionAudience {
  return device.platform === 'WEB' ? 'WEB' : 'APP';
}
