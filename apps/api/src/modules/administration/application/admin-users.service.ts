import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, User, UserKind, UserStatus } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone, PhoneNumber } from '../../../common/phone/phone-number';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { PermissionService } from '../../access-control/application/permission.service';
import { ROLES } from '../../access-control/domain/catalog';
import { SessionService } from '../../auth/application/session.service';
import type { Principal } from '../../auth/domain/principal';
import { AuditService } from '../../audit/audit.service';
import { ApprovalsService } from '../../finance/application/approvals.service';

interface RoleChangePayload {
  userId: string;
  roleKey: string;
  action: 'GRANT' | 'REVOKE';
}

const maskEmail = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1***$2');

/**
 * Staff user administration (docs/05 §15): masked search and views (PII only with
 * `users:read_pii`, audited), suspension with session revocation, and role changes through a
 * ROLE_GRANT approval that a second admin executes.
 */
@Injectable()
export class AdminUsersService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly permissions: PermissionService,
    private readonly sessions: SessionService,
    private readonly approvals: ApprovalsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('ROLE_GRANT', {
      execute: async (tx, approval, approverId) => this.executeRoleChange(tx, approval, approverId),
    });
  }

  async list(q: { phone?: string; status?: UserStatus; kind?: UserKind; cursor?: string; limit: number }) {
    const after = decodeCursor(q.cursor);
    const phone = q.phone
      ? PhoneNumber.parse(q.phone, this.config.get('PHONE_ALLOWED_PREFIXES')).e164
      : undefined;
    const rows = await this.prisma.user.findMany({
      where: {
        ...(phone && { phoneE164: phone }),
        ...(q.status && { status: q.status }),
        ...(q.kind && { kind: q.kind }),
        ...(after && { id: { lt: after.id } }),
      },
      include: { profile: { select: { displayName: true } } },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (u) => masked(u, u.profile?.displayName ?? null),
      (u) => ({ id: u.id }),
    );
  }

  async get(staff: Principal, id: string, unmask: boolean, client: ClientInfo) {
    const u = await this.prisma.user.findUnique({ where: { id }, include: { profile: true } });
    if (!u) throw new AppError('NOT_FOUND');
    const [roles, activeSessions, groups, openDisputes, holds] = await Promise.all([
      this.permissions.roleKeysOf(id),
      this.prisma.session.count({
        where: { userId: id, revokedAt: null, absoluteExpiresAt: { gt: this.clock.now() } },
      }),
      this.prisma.membership.count({ where: { userId: id, status: { in: ['CONFIRMED', 'ACTIVE'] } } }),
      this.prisma.dispute.count({
        where: {
          raisedById: id,
          status: { in: ['OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED'] },
        },
      }),
      this.prisma.riskEvent.count({
        where: { subjectUserId: id, isBlocking: true, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      }),
    ]);
    const base = {
      ...masked(u, u.profile?.displayName ?? null),
      suspendedAt: u.suspendedAt,
      suspensionReason: u.suspensionReason,
      deletionRequestedAt: u.deletionRequestedAt,
      roles,
      activeSessions,
      activeGroups: groups,
      openDisputes,
      activeHolds: holds,
    };
    if (!unmask) return { ...base, pii: null };
    const perms = await this.permissions.permissionsOf(staff.userId);
    if (!perms.has('users:read_pii')) throw new AppError('FORBIDDEN');
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staff.userId,
      action: 'user.pii_viewed',
      resourceType: 'user',
      resourceId: id,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
    return {
      ...base,
      pii: {
        phoneE164: u.phoneE164,
        email: u.email,
        givenName: u.profile?.givenName ?? null,
        fatherName: u.profile?.fatherName ?? null,
        grandfatherName: u.profile?.grandfatherName ?? null,
        dateOfBirth: u.profile?.dateOfBirth ?? null,
        region: u.profile?.region ?? null,
        city: u.profile?.city ?? null,
      },
    };
  }

  async suspend(
    staff: Principal,
    id: string,
    input: { reasonCode: string; note?: string },
    client: ClientInfo,
  ) {
    if (id === staff.userId) throw new AppError('USER_STATE_INVALID', 'Staff cannot suspend themselves');
    const revoked = await this.prisma.inTransaction(async (tx) => {
      const u = await this.lockUser(tx, id);
      if (u.status !== 'ACTIVE' && u.status !== 'LOCKED') throw new AppError('USER_STATE_INVALID');
      await tx.user.update({
        where: { id },
        data: {
          status: 'SUSPENDED',
          suspendedAt: this.clock.now(),
          suspensionReason: input.reasonCode,
          version: { increment: 1 },
        },
      });
      const live = await tx.session.findMany({
        where: { userId: id, revokedAt: null },
        select: { id: true },
      });
      const ids = live.map((s) => s.id);
      await this.sessions.revoke(tx, { sessionIds: ids }, 'ADMIN_SUSPENDED');
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'user.suspended',
        resourceType: 'user',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: input.reasonCode,
        changes: { from: u.status, note: input.note ?? null, sessionsRevoked: ids.length },
        ...clientAudit(client),
      });
      return ids;
    });
    // Access tokens of revoked sessions stop working at once, not at expiry.
    await this.sessions.denylist(revoked);
    return this.get(staff, id, false, client);
  }

  async reinstate(
    staff: Principal,
    id: string,
    input: { reasonCode: string; note?: string },
    client: ClientInfo,
  ) {
    await this.prisma.inTransaction(async (tx) => {
      const u = await this.lockUser(tx, id);
      if (u.status !== 'SUSPENDED') throw new AppError('USER_STATE_INVALID');
      await tx.user.update({
        where: { id },
        data: { status: 'ACTIVE', suspendedAt: null, suspensionReason: null, version: { increment: 1 } },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'user.reinstated',
        resourceType: 'user',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: input.reasonCode,
        changes: { note: input.note ?? null },
        ...clientAudit(client),
      });
    });
    return this.get(staff, id, false, client);
  }

  /** Creates the ROLE_GRANT approval; the change happens when a second admin approves it. */
  async requestRoleChange(
    staff: Principal,
    id: string,
    input: { roleKey: string; action: 'GRANT' | 'REVOKE'; reason: string },
    client: ClientInfo,
  ) {
    if (id === staff.userId) throw new AppError('ROLE_GRANT_INVALID', 'Nobody changes their own roles');
    return this.prisma.inTransaction(async (tx) => {
      const u = await this.lockUser(tx, id);
      await this.validateRoleChange(tx, u, input.roleKey, input.action);
      const approval = await this.approvals.create(tx, {
        type: 'ROLE_GRANT',
        targetType: 'user',
        targetId: id,
        payload: { userId: id, roleKey: input.roleKey, action: input.action },
        reason: input.reason,
        requestedById: staff.userId,
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'user.role_change_requested',
        resourceType: 'user',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: input.reason,
        changes: { roleKey: input.roleKey, action: input.action, approvalRequestId: approval.id },
        ...clientAudit(client),
      });
      return { approvalRequestId: approval.id, status: approval.status, expiresAt: approval.expiresAt };
    });
  }

  private async executeRoleChange(tx: Tx, approval: ApprovalRequest, approverId: string) {
    const p = approval.payload as unknown as RoleChangePayload;
    if (p.userId === approverId)
      throw new AppError('MAKER_CHECKER_VIOLATION', 'Nobody approves their own roles');
    const u = await this.lockUser(tx, p.userId);
    await this.validateRoleChange(tx, u, p.roleKey, p.action);
    const role = await tx.role.findUniqueOrThrow({ where: { key: p.roleKey } });
    if (p.action === 'GRANT') {
      await tx.userRole.create({ data: { userId: u.id, roleId: role.id, grantedById: approverId } });
    } else {
      await tx.userRole.updateMany({
        where: { userId: u.id, roleId: role.id, revokedAt: null },
        data: { revokedAt: this.clock.now() },
      });
    }
    await this.audit.record(tx, {
      actorType: 'STAFF',
      actorId: approverId,
      action: p.action === 'GRANT' ? 'user.role_granted' : 'user.role_revoked',
      resourceType: 'user',
      resourceId: u.id,
      outcome: 'SUCCESS',
      reason: approval.reason,
      changes: { roleKey: p.roleKey, approvalRequestId: approval.id, requestedById: approval.requestedById },
    });
    // Effective at the next request; the cache would otherwise keep old permissions for 60 s.
    await this.permissions.invalidate(u.id);
    return { userId: u.id, roleKey: p.roleKey, action: p.action };
  }

  private async validateRoleChange(tx: Tx, u: User, roleKey: string, action: 'GRANT' | 'REVOKE') {
    const def = ROLES.find((r) => r.key === roleKey);
    if (!def) throw new AppError('ROLE_GRANT_INVALID', 'Unknown role');
    if ((def.appliesTo === 'STAFF') !== (u.kind === 'STAFF')) {
      throw new AppError(
        'ROLE_GRANT_INVALID',
        'Staff roles are for staff accounts and customer roles for customers',
      );
    }
    if (def.key === 'CUSTOMER')
      throw new AppError('ROLE_GRANT_INVALID', 'The base customer role is not managed here');
    const held = await tx.userRole.count({
      where: { userId: u.id, role: { key: roleKey }, revokedAt: null },
    });
    if (action === 'GRANT' && held > 0) throw new AppError('ROLE_GRANT_INVALID', 'Role already held');
    if (action === 'REVOKE' && held === 0) throw new AppError('ROLE_GRANT_INVALID', 'Role not held');
  }

  private async lockUser(tx: Tx, id: string): Promise<User> {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    const u = await tx.user.findUnique({ where: { id } });
    if (!u) throw new AppError('NOT_FOUND');
    return u;
  }
}

function masked(u: User, displayName: string | null) {
  return {
    id: u.id,
    kind: u.kind,
    status: u.status,
    kycLevel: u.kycLevel,
    phoneMasked: u.phoneE164 ? maskPhone(u.phoneE164) : null,
    emailMasked: u.email ? maskEmail(u.email) : null,
    displayName,
    preferredLocale: u.preferredLocale,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}
