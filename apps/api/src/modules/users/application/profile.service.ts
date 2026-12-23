import { Injectable } from '@nestjs/common';
import { Trust, trustForUsers } from '../../../common/domain/trust';
import type { Locale, User, UserProfile } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { assertVersion, etagOf } from '../../../common/http/etag';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { addDays, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { PermissionService } from '../../access-control/application/permission.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { Capabilities, EntitlementsService } from './entitlements.service';

export interface AddressInput {
  region?: string | null;
  city?: string | null;
  subCity?: string | null;
  woreda?: string | null;
  kebele?: string | null;
}

export interface UpdateMeInput {
  givenName?: string;
  fatherName?: string;
  grandfatherName?: string | null;
  displayName?: string | null;
  dateOfBirth?: string | null;
  address?: AddressInput;
  preferredLocale?: Locale;
}

export interface MeView {
  id: string;
  phoneMasked: string | null;
  status: string;
  kycLevel: string;
  preferredLocale: Locale;
  profile: {
    givenName: string;
    fatherName: string;
    grandfatherName: string | null;
    displayName: string | null;
    dateOfBirth: string | null;
    address: Required<AddressInput>;
  } | null;
  roles: string[];
  capabilities: Capabilities;
  trust: Trust;
  deletionScheduledFor: Date | null;
  createdAt: Date;
  etag: string;
}

export interface BlockingItem {
  type: 'MEMBERSHIP' | 'OBLIGATION' | 'DISPUTE' | 'PAYOUT';
  id: string;
}

/** Legal identity fields frozen once identity is verified (L2). */
const LOCKED_AT_L2 = ['givenName', 'fatherName', 'grandfatherName', 'dateOfBirth'] as const;

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly permissions: PermissionService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async me(userId: string): Promise<MeView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user) throw new AppError('NOT_FOUND');
    return this.view(user);
  }

  async update(principal: Principal, expectedVersion: number, input: UpdateMeInput, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      const [user] = await tx.$queryRaw<Array<Pick<User, 'id'>>>`
        SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
      if (!user) throw new AppError('NOT_FOUND');
      const current = await tx.user.findUniqueOrThrow({
        where: { id: principal.userId },
        include: { profile: true },
      });
      assertVersion(expectedVersion, current.version);

      const changed = changedFields(current.profile, input);
      if (kycAtLeast(current.kycLevel, 'L2_VERIFIED')) {
        const locked = changed.filter((f) => (LOCKED_AT_L2 as readonly string[]).includes(f));
        if (locked.length) {
          throw new AppError(
            'FIELD_LOCKED_BY_VERIFICATION',
            undefined,
            {},
            locked.map((field) => ({ field, code: 'LOCKED' })),
          );
        }
      }
      if (input.dateOfBirth) assertPlausibleBirthDate(input.dateOfBirth, this.clock.now());

      const profileData = {
        ...(input.givenName !== undefined && { givenName: input.givenName.trim() }),
        ...(input.fatherName !== undefined && { fatherName: input.fatherName.trim() }),
        ...(input.grandfatherName !== undefined && {
          grandfatherName: input.grandfatherName?.trim() || null,
        }),
        ...(input.displayName !== undefined && { displayName: input.displayName?.trim() || null }),
        ...(input.dateOfBirth !== undefined && {
          dateOfBirth: input.dateOfBirth ? new Date(`${input.dateOfBirth}T00:00:00Z`) : null,
        }),
        ...(input.address && addressData(input.address)),
      };
      if (Object.keys(profileData).length) {
        if (current.profile) {
          await tx.userProfile.update({ where: { userId: current.id }, data: profileData });
        } else {
          if (!input.givenName || !input.fatherName) {
            throw new AppError('PROFILE_INCOMPLETE', 'Given name and father name are required', {}, [
              { field: input.givenName ? 'fatherName' : 'givenName', code: 'REQUIRED' },
            ]);
          }
          await tx.userProfile.create({
            data: {
              ...profileData,
              userId: current.id,
              givenName: input.givenName,
              fatherName: input.fatherName,
            },
          });
        }
      }
      await tx.user.update({
        where: { id: current.id },
        data: {
          version: { increment: 1 },
          ...(input.preferredLocale && { preferredLocale: input.preferredLocale }),
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'user.profile_updated',
        resourceType: 'user',
        resourceId: principal.userId,
        outcome: 'SUCCESS',
        // Field names only: values are personal data.
        changes: { fields: [...changed, ...(input.preferredLocale ? ['preferredLocale'] : [])] },
        ...clientAudit(client),
      });
    });
    return this.me(principal.userId);
  }

  /** Items that must be closed before an account can be erased (docs/03 §5). */
  async blockingItems(userId: string, db: Tx | PrismaService = this.prisma): Promise<BlockingItem[]> {
    const [memberships, obligations, disputes, payouts] = await Promise.all([
      db.membership.findMany({
        where: { userId, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED', 'ACTIVE', 'SUSPENDED'] } },
        select: { id: true },
        take: 50,
      }),
      db.contributionObligation.findMany({
        where: { membership: { userId }, status: { in: ['DUE', 'PROCESSING', 'OVERDUE', 'DEFAULTED'] } },
        select: { id: true },
        take: 50,
      }),
      db.dispute.findMany({
        where: {
          raisedById: userId,
          status: { notIn: ['RESOLVED', 'REJECTED', 'CLOSED'] },
        },
        select: { id: true },
        take: 50,
      }),
      db.payoutRequest.findMany({
        where: {
          recipient: { userId },
          status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED', 'FAILED'] },
        },
        select: { id: true },
        take: 50,
      }),
    ]);
    return [
      ...memberships.map((r) => ({ type: 'MEMBERSHIP' as const, id: r.id })),
      ...obligations.map((r) => ({ type: 'OBLIGATION' as const, id: r.id })),
      ...disputes.map((r) => ({ type: 'DISPUTE' as const, id: r.id })),
      ...payouts.map((r) => ({ type: 'PAYOUT' as const, id: r.id })),
    ];
  }

  async requestDeletion(principal: Principal, client: ClientInfo) {
    const now = this.clock.now();
    const requestedAt = await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id: principal.userId } });
      if (user.deletionRequestedAt) return user.deletionRequestedAt;
      const blocking = await this.blockingItems(principal.userId, tx);
      if (blocking.length)
        throw new AppError('ACCOUNT_HAS_OPEN_OBLIGATIONS', undefined, { blockingItems: blocking });
      // Open applications are withdrawn: they would otherwise become memberships.
      await tx.membershipApplication.updateMany({
        where: { applicantId: user.id, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] } },
        data: { status: 'WITHDRAWN', decisionReasonCode: 'ACCOUNT_DELETION' },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { status: 'DELETION_REQUESTED', deletionRequestedAt: now, version: { increment: 1 } },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'user.deletion_requested',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return now;
    });
    return {
      status: 'PENDING' as const,
      requestedAt,
      scheduledFor: addDays(requestedAt, this.config.get('ACCOUNT_DELETION_COOLING_DAYS')),
    };
  }

  async cancelDeletion(principal: Principal, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: principal.userId, status: 'DELETION_REQUESTED', anonymisedAt: null },
        data: { status: 'ACTIVE', deletionRequestedAt: null, version: { increment: 1 } },
      });
      if (updated.count !== 1) throw new AppError('DELETION_NOT_REQUESTED');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'user.deletion_cancelled',
        resourceType: 'user',
        resourceId: principal.userId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  private async view(user: User & { profile: UserProfile | null }): Promise<MeView> {
    const p = user.profile;
    return {
      id: user.id,
      phoneMasked: user.phoneE164 ? maskPhone(user.phoneE164) : null,
      status: user.status,
      kycLevel: user.kycLevel,
      preferredLocale: user.preferredLocale,
      profile: p
        ? {
            givenName: p.givenName,
            fatherName: p.fatherName,
            grandfatherName: p.grandfatherName,
            displayName: p.displayName,
            dateOfBirth: p.dateOfBirth ? p.dateOfBirth.toISOString().slice(0, 10) : null,
            address: {
              region: p.region,
              city: p.city,
              subCity: p.subCity,
              woreda: p.woreda,
              kebele: p.kebele,
            },
          }
        : null,
      roles: await this.permissions.roleKeysOf(user.id),
      capabilities: await this.entitlements.capabilities(user),
      trust: (await trustForUsers(this.prisma, [user.id])).get(user.id)!,
      deletionScheduledFor: user.deletionRequestedAt
        ? addDays(user.deletionRequestedAt, this.config.get('ACCOUNT_DELETION_COOLING_DAYS'))
        : null,
      createdAt: user.createdAt,
      etag: etagOf(user.version),
    };
  }
}

function changedFields(profile: UserProfile | null, input: UpdateMeInput): string[] {
  const out: string[] = [];
  const cmp = (field: string, next: unknown, prev: unknown) => {
    if (next !== undefined && (next ?? null) !== (prev ?? null)) out.push(field);
  };
  cmp('givenName', input.givenName?.trim(), profile?.givenName);
  cmp('fatherName', input.fatherName?.trim(), profile?.fatherName);
  cmp(
    'grandfatherName',
    input.grandfatherName === undefined ? undefined : input.grandfatherName?.trim() || null,
    profile?.grandfatherName,
  );
  cmp(
    'displayName',
    input.displayName === undefined ? undefined : input.displayName?.trim() || null,
    profile?.displayName,
  );
  cmp(
    'dateOfBirth',
    input.dateOfBirth,
    profile?.dateOfBirth ? profile.dateOfBirth.toISOString().slice(0, 10) : null,
  );
  if (input.address) out.push('address');
  return out;
}

function addressData(a: AddressInput) {
  const v = (s: string | null | undefined) => (s === undefined ? undefined : s?.trim() || null);
  return {
    ...(a.region !== undefined && { region: v(a.region) }),
    ...(a.city !== undefined && { city: v(a.city) }),
    ...(a.subCity !== undefined && { subCity: v(a.subCity) }),
    ...(a.woreda !== undefined && { woreda: v(a.woreda) }),
    ...(a.kebele !== undefined && { kebele: v(a.kebele) }),
  };
}

function assertPlausibleBirthDate(value: string, now: Date): void {
  const d = new Date(`${value}T00:00:00Z`);
  if (
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== value ||
    d >= now ||
    d.getUTCFullYear() < 1900
  ) {
    throw new AppError('VALIDATION_FAILED', 'Invalid date of birth', {}, [
      { field: 'dateOfBirth', code: 'INVALID' },
    ]);
  }
}
