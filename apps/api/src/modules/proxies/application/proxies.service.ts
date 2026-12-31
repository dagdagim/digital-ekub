import { Injectable } from '@nestjs/common';
import type { ProxyRelationship } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { maskPhone, PhoneNumber } from '../../../common/phone/phone-number';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import { OtpService } from '../../auth/application/otp.service';
import type { Principal } from '../../auth/domain/principal';
import { displayNameOf } from '../../ekub/application/group-access';
import { CriticalSmsService } from '../../notifications/application/critical-sms.service';

/** One member can have at most two helpers; one helper can manage up to five members. */
const MAX_PROXIES_PER_MEMBER = 2;
const MAX_MEMBERS_PER_PROXY = 5;
export const RELATIONSHIPS = ['CHILD', 'SPOUSE', 'SIBLING', 'PARENT', 'RELATIVE', 'OTHER'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

/**
 * A relative manages the Ekub payments of a member who has no smartphone. The member agrees by
 * giving the relative a code sent to the member's own phone. The relationship only lets the
 * proxy use routes marked ProxyAllowed (see AuthGuard); payouts still go only to the member's own
 * account, and the member, the proxy or support can end it at any time.
 */
@Injectable()
export class ProxiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly otp: OtpService,
    private readonly sms: CriticalSmsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Asks the member for consent. The answer looks the same whether or not the number has an
   * account, so this cannot be used to find out who is registered.
   */
  async request(
    principal: Principal,
    input: { memberPhone: string; relationship: Relationship },
    client: ClientInfo,
  ) {
    const phone = PhoneNumber.parse(input.memberPhone, this.config.get('PHONE_ALLOWED_PREFIXES'));
    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: principal.userId },
      include: { profile: true },
    });
    if (me.phoneE164 === phone.e164) {
      throw new AppError('VALIDATION_FAILED', 'You cannot be your own helper', {}, [
        { field: 'memberPhone', code: 'SELF' },
      ]);
    }
    await this.assertProxyCapacity(principal.userId);
    const member = await this.prisma.user.findFirst({
      where: { phoneE164: phone.e164, kind: 'CUSTOMER', status: 'ACTIVE' },
    });
    if (!member) {
      const challenge = await this.otp.issue(
        { purpose: 'PROXY_CONSENT', phoneE164: phone.e164, userId: null, locale: 'am', device: null },
        { ip: client.ip, deliver: false },
      );
      return { id: randomUUID(), status: 'PENDING_CONSENT' as const, ...challenge };
    }

    const relationship = await this.prisma.inTransaction(async (tx) => {
      // A new request replaces an unanswered one for the same pair.
      await tx.proxyRelationship.updateMany({
        where: { proxyUserId: principal.userId, memberUserId: member.id, status: 'PENDING_CONSENT' },
        data: { status: 'REVOKED', revokedAt: this.clock.now(), revokedById: principal.userId },
      });
      const live = await tx.proxyRelationship.findFirst({
        where: { proxyUserId: principal.userId, memberUserId: member.id, status: 'ACTIVE' },
      });
      if (live) throw new AppError('VALIDATION_FAILED', 'You already help this member');
      const row = await tx.proxyRelationship.create({
        data: { memberUserId: member.id, proxyUserId: principal.userId, relationship: input.relationship },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'proxy.requested',
        resourceType: 'proxy_relationship',
        resourceId: row.id,
        outcome: 'SUCCESS',
        changes: { memberUserId: member.id, relationship: input.relationship },
        ...clientAudit(client),
      });
      return row;
    });
    // First say who is asking and why, then send the code.
    await this.sms.enqueue(
      {
        to: member.phoneE164!,
        template: 'PROXY_CONSENT_REQUEST',
        locale: member.preferredLocale,
        vars: { name: displayNameOf(me.profile), phone: me.phoneE164 ? maskPhone(me.phoneE164) : '' },
      },
      `proxy-request-${relationship.id}`,
    );
    const challenge = await this.otp.issue(
      {
        purpose: 'PROXY_CONSENT',
        phoneE164: member.phoneE164!,
        userId: member.id,
        locale: member.preferredLocale,
        device: null,
      },
      { ip: client.ip, deliver: true },
    );
    return { id: relationship.id, status: relationship.status, ...challenge };
  }

  /** The helper types the code the member read out to them. */
  async confirm(
    principal: Principal,
    id: string,
    input: { challengeId: string; code: string },
    client: ClientInfo,
  ) {
    const { continuationToken } = await this.otp.verify(input.challengeId, input.code);
    const ctx = await this.otp.consumeContinuation(continuationToken, 'PROXY_CONSENT');
    const rel = await this.prisma.proxyRelationship.findUnique({ where: { id } });
    if (
      !rel ||
      rel.proxyUserId !== principal.userId ||
      rel.status !== 'PENDING_CONSENT' ||
      ctx.userId !== rel.memberUserId
    ) {
      throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: 0 });
    }
    await this.assertProxyCapacity(principal.userId);
    const activeForMember = await this.prisma.proxyRelationship.count({
      where: { memberUserId: rel.memberUserId, status: 'ACTIVE' },
    });
    if (activeForMember >= MAX_PROXIES_PER_MEMBER) {
      throw new AppError('VALIDATION_FAILED', 'This member already has two helpers', {}, [
        { field: 'memberPhone', code: 'MEMBER_LIMIT' },
      ]);
    }
    const now = this.clock.now();
    const updated = await this.prisma.inTransaction(async (tx) => {
      const row = await tx.proxyRelationship.update({
        where: { id },
        data: { status: 'ACTIVE', consentedAt: now },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'proxy.activated',
        resourceType: 'proxy_relationship',
        resourceId: id,
        outcome: 'SUCCESS',
        changes: { memberUserId: rel.memberUserId, consent: 'SMS_CODE' },
        ...clientAudit(client),
      });
      return row;
    });
    const [member, proxy] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: rel.memberUserId } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId }, include: { profile: true } }),
    ]);
    await this.sms.enqueue(
      {
        to: member.phoneE164!,
        template: 'PROXY_ACTIVE',
        locale: member.preferredLocale,
        vars: { name: displayNameOf(proxy.profile) },
      },
      `proxy-active-${id}`,
    );
    return (await this.views([updated]))[0]!;
  }

  /** Members I help, and the people who help me. */
  async list(principal: Principal) {
    const rows = await this.prisma.proxyRelationship.findMany({
      where: {
        OR: [{ proxyUserId: principal.userId }, { memberUserId: principal.userId }],
        status: { in: ['PENDING_CONSENT', 'ACTIVE'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    const views = await this.views(rows);
    return {
      helping: views.filter((v, i) => rows[i]!.proxyUserId === principal.userId),
      helpedBy: views.filter((v, i) => rows[i]!.memberUserId === principal.userId),
    };
  }

  /** Either person can end it at any time. */
  async revoke(principal: Principal, id: string, client: ClientInfo) {
    const rel = await this.prisma.proxyRelationship.findUnique({ where: { id } });
    if (!rel || (rel.proxyUserId !== principal.userId && rel.memberUserId !== principal.userId)) {
      throw new AppError('NOT_FOUND');
    }
    return this.end(rel, { type: 'CUSTOMER', id: principal.userId }, client);
  }

  /** One person's helpers and the people they help; with no one named, the newest. */
  async staffList(userId?: string) {
    const rows = await this.prisma.proxyRelationship.findMany({
      where: userId ? { OR: [{ proxyUserId: userId }, { memberUserId: userId }] } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return this.views(rows);
  }

  /** Support ends it, e.g. when a member without a smartphone calls in. */
  async staffRevoke(staffId: string, id: string, reason: string, client: ClientInfo) {
    const rel = await this.prisma.proxyRelationship.findUnique({ where: { id } });
    if (!rel) throw new AppError('NOT_FOUND');
    return this.end(rel, { type: 'STAFF', id: staffId, reason }, client);
  }

  // ----------------------------------------------------------------

  private async end(
    rel: ProxyRelationship,
    actor: { type: 'CUSTOMER' | 'STAFF'; id: string; reason?: string },
    client: ClientInfo,
  ) {
    if (rel.status === 'REVOKED') return (await this.views([rel]))[0]!;
    const updated = await this.prisma.inTransaction(async (tx) => {
      const row = await tx.proxyRelationship.update({
        where: { id: rel.id },
        data: { status: 'REVOKED', revokedAt: this.clock.now(), revokedById: actor.id },
      });
      await this.audit.record(tx, {
        actorType: actor.type,
        actorId: actor.id,
        action: 'proxy.revoked',
        resourceType: 'proxy_relationship',
        resourceId: rel.id,
        outcome: 'SUCCESS',
        reason: actor.reason ?? null,
        changes: { memberUserId: rel.memberUserId, proxyUserId: rel.proxyUserId },
        ...clientAudit(client),
      });
      return row;
    });
    return (await this.views([updated]))[0]!;
  }

  private async assertProxyCapacity(proxyUserId: string) {
    const helping = await this.prisma.proxyRelationship.count({
      where: { proxyUserId, status: 'ACTIVE' },
    });
    if (helping >= MAX_MEMBERS_PER_PROXY) {
      throw new AppError('VALIDATION_FAILED', 'You already help five members', {}, [
        { field: 'memberPhone', code: 'PROXY_LIMIT' },
      ]);
    }
  }

  private async views(rows: ProxyRelationship[]) {
    const ids = [...new Set(rows.flatMap((r) => [r.memberUserId, r.proxyUserId]))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, phoneE164: true, profile: true },
    });
    const person = (id: string) => {
      const u = users.find((x) => x.id === id);
      return {
        userId: id,
        name: displayNameOf(u?.profile),
        phoneMasked: u?.phoneE164 ? maskPhone(u.phoneE164) : null,
      };
    };
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      relationship: r.relationship,
      member: person(r.memberUserId),
      proxy: person(r.proxyUserId),
      consentedAt: r.consentedAt,
      revokedAt: r.revokedAt,
      createdAt: r.createdAt,
    }));
  }
}
