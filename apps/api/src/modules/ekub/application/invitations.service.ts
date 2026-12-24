import { Injectable, Logger } from '@nestjs/common';
import { Invitation, InvitationChannel, Locale, Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import * as QRCode from 'qrcode';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { trustForUser } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { PhoneNumber } from '../../../common/phone/phone-number';
import { hmacSha256Hex, randomToken, sha256Hex } from '../../../common/security/crypto';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { SystemSettings } from '../../administration/application/system-settings';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { CriticalSmsService } from '../../notifications/application/critical-sms.service';
import { payoutPerRound, rulesFromRow, rulesView } from '../domain/rules';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { displayNameOf, GroupAccess } from './group-access';
import { membershipView } from './memberships.service';
import { MembershipEngine } from './membership-engine';
import { ReferralsService } from './referrals.service';

export interface CreateInvitationInput {
  channel: InvitationChannel;
  phone?: string;
  maxUses?: number;
  expiresInHours?: number;
}

export interface InvitationSecret {
  token?: string;
  code?: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger('Invitations');

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly sms: CriticalSmsService,
    private readonly audit: AuditService,
    private readonly settings: SystemSettings,
    private readonly referrals: ReferralsService,
  ) {}

  async create(principal: Principal, groupId: string, input: CreateInvitationInput, client: ClientInfo) {
    const now = this.clock.now();
    const expiresAt = addHours(now, input.expiresInHours ?? 72);
    let token: string | undefined;
    let code: string | undefined;
    const result = await this.prisma.inTransaction(async (tx) => {
      const { group } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER', 'GROUP_ADMIN'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (group.status !== 'DRAFT' && group.status !== 'RECRUITING')
        throw new AppError('GROUP_NOT_RECRUITING');

      let inviteePhone: string | null = null;
      let inviteeUserId: string | null = null;
      let maxUses = input.maxUses ?? 1;
      let smsTo: { phone: string; locale: Locale } | null = null;
      if (input.channel === 'DIRECT') {
        if (!input.phone) {
          throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'phone', code: 'REQUIRED' }]);
        }
        inviteePhone = PhoneNumber.parse(input.phone, this.config.get('PHONE_ALLOWED_PREFIXES')).e164;
        const invitee = await tx.user.findUnique({
          where: { phoneE164: inviteePhone },
          select: { id: true, kind: true, preferredLocale: true },
        });
        if (invitee?.kind === 'CUSTOMER') {
          inviteeUserId = invitee.id;
          const member = await tx.membership.findFirst({
            where: { groupId, userId: invitee.id, status: { in: LIVE_MEMBERSHIP } },
            select: { id: true },
          });
          if (member) throw new AppError('ALREADY_MEMBER');
        }
        maxUses = 1;
        token = randomToken(16);
        smsTo = { phone: inviteePhone, locale: invitee?.preferredLocale ?? 'am' };
      } else if (input.channel === 'LINK') {
        token = randomToken(16); // 128-bit
      } else {
        code = await this.uniqueCode(tx);
      }

      const invitation = await tx.invitation.create({
        data: {
          groupId,
          invitedById: principal.userId,
          channel: input.channel,
          inviteePhoneE164: inviteePhone,
          inviteeUserId,
          tokenHash: token ? sha256Hex(token) : null,
          codeHash: code ? this.codeHash(code) : null,
          maxUses,
          expiresAt,
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'invitation.created',
        resourceType: 'invitation',
        resourceId: invitation.id,
        groupId,
        outcome: 'SUCCESS',
        changes: { channel: input.channel, maxUses, expiresAt: expiresAt.toISOString() },
        ...clientAudit(client),
      });
      const organizer = await tx.user.findUniqueOrThrow({
        where: { id: principal.userId },
        include: { profile: true },
      });
      return { invitation, groupName: group.name, organizerName: displayNameOf(organizer.profile), smsTo };
    });

    const link = token ? `${this.config.get('APP_PUBLIC_URL').replace(/\/$/, '')}/i/${token}` : undefined;
    const smsTo = result.smsTo;
    if (smsTo && link) {
      // Sent after commit, straight to the SMS queue: the plaintext token never enters the outbox table.
      await this.sms
        .enqueue(
          {
            to: smsTo.phone,
            template: 'INVITATION_DIRECT',
            locale: smsTo.locale,
            vars: { organizer: result.organizerName, group: result.groupName, link },
          },
          `invite-${result.invitation.id}`,
        )
        .catch((err: unknown) =>
          this.logger.error({ err, invitationId: result.invitation.id }, 'invite SMS enqueue failed'),
        );
    }
    const shareable = result.invitation.channel === 'LINK' ? link : undefined;
    return {
      ...invitationView(result.invitation, now),
      // Shown once; DIRECT links go only to the invitee's phone.
      link: shareable,
      code,
      ...(shareable && (await shareExtras(shareable, result.groupName))),
    };
  }

  async list(principal: Principal, groupId: string) {
    await this.access.member(groupId, principal.userId, {
      roles: ['ORGANIZER', 'GROUP_ADMIN'],
      statuses: LIVE_MEMBERSHIP,
    });
    const now = this.clock.now();
    const rows = await this.prisma.invitation.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => invitationView(r, now));
  }

  async revoke(principal: Principal, invitationId: string, client: ClientInfo): Promise<void> {
    const inv = await this.prisma.invitation.findUnique({ where: { id: invitationId } });
    if (!inv) throw new AppError('NOT_FOUND');
    await this.prisma.inTransaction(async (tx) => {
      // Non-managers of the invitation's group get 404, like a missing invitation.
      await this.access
        .member(inv.groupId, principal.userId, {
          roles: ['ORGANIZER', 'GROUP_ADMIN'],
          statuses: LIVE_MEMBERSHIP,
          lock: tx,
        })
        .catch((e: unknown) => {
          throw e instanceof AppError && e.code === 'FORBIDDEN' ? new AppError('NOT_FOUND') : e;
        });
      await tx.invitation.updateMany({
        where: { id: inv.id, status: 'PENDING' },
        data: { status: 'REVOKED', revokedAt: this.clock.now() },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'invitation.revoked',
        resourceType: 'invitation',
        resourceId: inv.id,
        groupId: inv.groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  async preview(principal: Principal, secret: InvitationSecret) {
    const inv = await this.resolve(this.prisma, principal.userId, secret);
    const group = await this.prisma.ekubGroup.findUniqueOrThrow({ where: { id: inv.groupId } });
    const rules = await this.prisma.ekubRuleVersion.findUniqueOrThrow({
      where: { id: group.currentRuleVersionId! },
    });
    const organizer = await this.prisma.user.findUniqueOrThrow({
      where: { id: group.organizerId },
      include: { profile: true },
    });
    const live = await this.prisma.membership.count({
      where: { groupId: group.id, status: { in: LIVE_MEMBERSHIP } },
    });
    const spec = rulesFromRow(rules);
    return {
      groupId: group.id,
      referenceCode: group.referenceCode,
      name: group.name,
      description: group.description,
      status: group.status,
      organizer: {
        displayName: displayNameOf(organizer.profile),
        verified: organizer.kycLevel === 'L2_VERIFIED',
        trust: await trustForUser(this.prisma, organizer.id),
      },
      rules: rulesView(spec, { version: rules.version, status: rules.status, hash: rules.agreementHash }),
      payoutPerRound: payoutPerRound(spec).toJSON(),
      capacityLeft: Math.max(0, rules.maxMembers - live),
      expiresAt: inv.expiresAt,
    };
  }

  async accept(
    principal: Principal,
    secret: InvitationSecret & { agreementHash: string },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const found = await this.resolve(tx, principal.userId, secret);
      const { group, rules } = await this.engine.lockGroup(tx, found.groupId);
      // Re-read under the group lock: use counts are decided serially.
      const inv = await tx.invitation.findUniqueOrThrow({ where: { id: found.id } });
      if (!this.usable(inv)) throw new AppError('INVITATION_NOT_FOUND');
      if (group.status !== 'RECRUITING') throw new AppError('GROUP_NOT_RECRUITING');

      const user = await tx.user.findUniqueOrThrow({ where: { id: principal.userId } });
      if (user.status !== 'ACTIVE') throw new AppError('FORBIDDEN', 'Account cannot join groups');
      if (!kycAtLeast(user.kycLevel, rules.minKycLevel)) {
        throw new AppError('KYC_LEVEL_INSUFFICIENT', undefined, { requiredLevel: rules.minKycLevel });
      }
      if (secret.agreementHash !== rules.agreementHash) {
        throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, { currentHash: rules.agreementHash });
      }
      // When signatures are required, the member joins unconfirmed and confirms by signing.
      const mustSign = await this.settings.get('agreements.signature_required', tx);
      const membership = await this.engine.join(tx, {
        group,
        rules,
        userId: user.id,
        source: 'INVITATION',
        invitationId: inv.id,
        // Joining with the agreement already accepted unless the organizer wants a second confirmation.
        confirmedHash: rules.requiresJoinApproval || mustSign ? undefined : secret.agreementHash,
        actor: { type: 'CUSTOMER', id: user.id },
      });
      // Whoever sent the invitation brought this member in.
      await this.referrals.recordJoin(tx, {
        referrerUserId: inv.invitedById,
        referredUserId: user.id,
        groupId: group.id,
      });
      const uses = inv.useCount + 1;
      await tx.invitation.update({
        where: { id: inv.id },
        data: {
          useCount: uses,
          ...(uses >= inv.maxUses && { status: inv.maxUses === 1 ? 'ACCEPTED' : 'EXHAUSTED' }),
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'invitation.accepted',
        resourceType: 'invitation',
        resourceId: inv.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        changes: { membershipId: membership.id },
        ...clientAudit(client),
      });
      const position = await tx.payoutPosition.findUnique({
        where: { groupId_membershipId: { groupId: group.id, membershipId: membership.id } },
      });
      const fresh = await tx.membership.findUniqueOrThrow({ where: { id: membership.id } });
      return membershipView(fresh, position?.position ?? null);
    });
  }

  /**
   * Finds a usable invitation. Expired, revoked, exhausted and unknown invitations are all
   * INVITATION_NOT_FOUND (no oracle), except an expired DIRECT invitation addressed to the
   * caller, which is reported as expired.
   */
  private async resolve(
    db: Tx | PrismaService,
    userId: string,
    secret: InvitationSecret,
  ): Promise<Invitation> {
    if (!!secret.token === !!secret.code) {
      throw new AppError('VALIDATION_FAILED', 'Provide either a token or a code', {}, [
        { field: 'token', code: 'ONE_OF' },
      ]);
    }
    const inv = secret.token
      ? await db.invitation.findUnique({ where: { tokenHash: sha256Hex(secret.token) } })
      : await db.invitation.findUnique({ where: { codeHash: this.codeHash(secret.code!) } });
    if (!inv) throw new AppError('INVITATION_NOT_FOUND');
    if (inv.channel === 'DIRECT') {
      const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { phoneE164: true } });
      const addressedToCaller =
        inv.inviteeUserId === userId || (!!user.phoneE164 && inv.inviteePhoneE164 === user.phoneE164);
      if (!addressedToCaller) throw new AppError('INVITATION_NOT_FOUND');
      if (inv.status === 'PENDING' && inv.expiresAt <= this.clock.now())
        throw new AppError('INVITATION_EXPIRED');
    }
    if (!this.usable(inv)) throw new AppError('INVITATION_NOT_FOUND');
    const group = await db.ekubGroup.findUnique({ where: { id: inv.groupId }, select: { status: true } });
    if (!group || (group.status !== 'DRAFT' && group.status !== 'RECRUITING'))
      throw new AppError('INVITATION_NOT_FOUND');
    return inv;
  }

  private usable(inv: Invitation): boolean {
    return inv.status === 'PENDING' && inv.expiresAt > this.clock.now() && inv.useCount < inv.maxUses;
  }

  private codeHash(code: string): string {
    const normalised = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return hmacSha256Hex(this.config.hmacPepper, `invite-code:${normalised}`);
  }

  private async uniqueCode(tx: Tx): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      let raw = '';
      for (let i = 0; i < 8; i++) raw += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
      if (
        !(await tx.invitation.findUnique({ where: { codeHash: this.codeHash(code) }, select: { id: true } }))
      )
        return code;
    }
    throw new AppError('SERVICE_UNAVAILABLE', 'Could not allocate an invitation code');
  }
}

function invitationView(inv: Invitation, now: Date) {
  const expired = inv.status === 'PENDING' && inv.expiresAt <= now;
  return {
    id: inv.id,
    groupId: inv.groupId,
    channel: inv.channel,
    status: expired ? 'EXPIRED' : inv.status,
    inviteePhoneMasked: inv.inviteePhoneE164
      ? `${inv.inviteePhoneE164.slice(0, 5)}****${inv.inviteePhoneE164.slice(-4)}`
      : null,
    maxUses: inv.maxUses,
    useCount: inv.useCount,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  };
}

export const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/** A QR code to show or print, and a ready Telegram share link, for an invite link. */
async function shareExtras(link: string, groupName: string) {
  const text = `Join my Ekub "${groupName}" on Digital Ekub`;
  return {
    qrSvg: await QRCode.toString(link, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' }),
    telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`,
  };
}
