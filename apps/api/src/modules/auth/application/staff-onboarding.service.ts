import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { authenticator } from 'otplib';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { FieldCipher } from '../../../common/security/field-cipher';
import { randomToken, sha256Hex } from '../../../common/security/crypto';
import { Clock } from '../../../common/time/clock';
import { ROLES } from '../../access-control/domain/catalog';
import { PermissionService } from '../../access-control/application/permission.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../domain/principal';
import { SecretHasher } from './pin.service';
import { totpAad } from './staff-auth.service';

/** Sign-ups waiting at once; more are refused until an administrator approves or rejects some. */
export const MAX_PENDING_SIGNUPS = 20;

/** How long an invitation link works. */
export const INVITE_TTL_HOURS = 48;

/**
 * Working staff roles a SUPER_ADMIN may give by invitation, on their own (audited). A new
 * SUPER_ADMIN, or a change to an existing person's roles, still goes through the two-person
 * role-grant approval.
 */
export const INVITABLE_ROLES = ROLES.filter((r) => r.appliesTo === 'STAFF' && r.key !== 'SUPER_ADMIN').map(
  (r) => r.key,
);

export type InvitationStatus = 'PENDING' | 'USED' | 'REVOKED' | 'EXPIRED';

const roleName = (key: string) => ROLES.find((r) => r.key === key)?.name ?? key;

/**
 * New staff accounts: one-time invitations, and self sign-ups an administrator approves.
 * Invitations: the administrator gets a link once; only the token's SHA-256 is stored.
 * Sign-ups: the account is created inactive with no role, cannot sign in, and sees nothing until
 * an administrator approves it with a working role (the applicant asks, the administrator decides).
 * Either way the person chooses their own password and gets their own authenticator key, so
 * nobody else ever sees either.
 */
@Injectable()
export class StaffOnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: SecretHasher,
    private readonly cipher: FieldCipher,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    private readonly permissions: PermissionService,
  ) {}

  async create(staff: Principal, input: { email: string; roleKey: string }, client: ClientInfo) {
    const email = input.email.trim().toLowerCase();
    if (!INVITABLE_ROLES.includes(input.roleKey)) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Invitations give a working staff role; a Super administrator needs the two-person role approval',
      );
    }
    const token = randomToken(32);
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_HOURS * 3600_000);

    const invitation = await this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff:invite:${email}`}))`;
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
        throw new AppError('CONFLICT', 'An account with this email already exists');
      }
      // A new link replaces any earlier one for the same email that is still open.
      await tx.staffInvitation.updateMany({
        where: { email, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now },
      });
      const row = await tx.staffInvitation.create({
        data: {
          email,
          roleKey: input.roleKey,
          tokenHash: sha256Hex(token),
          createdById: staff.userId,
          expiresAt,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'admin.staff.invite',
        resourceType: 'staff_invitation',
        resourceId: row.id,
        outcome: 'SUCCESS',
        changes: { email, roleKey: input.roleKey },
        ...clientAudit(client),
      });
      return row;
    });

    return {
      id: invitation.id,
      email,
      roleKey: invitation.roleKey,
      roleName: roleName(invitation.roleKey),
      expiresAt: invitation.expiresAt,
      token,
    };
  }

  async list() {
    const now = this.clock.now();
    const rows = await this.prisma.staffInvitation.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { createdBy: { select: { email: true } } },
    });
    return {
      roles: INVITABLE_ROLES.map((key) => ({ key, name: roleName(key) })),
      items: rows.map((r) => ({
        id: r.id,
        email: r.email,
        roleKey: r.roleKey,
        roleName: roleName(r.roleKey),
        status: statusOf(r, now),
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
        usedAt: r.usedAt,
        createdBy: r.createdBy.email ?? '',
      })),
    };
  }

  async revoke(staff: Principal, id: string, client: ClientInfo) {
    const now = this.clock.now();
    return this.prisma.inTransaction(async (tx) => {
      const row = await tx.staffInvitation.findUnique({ where: { id } });
      if (!row) throw new AppError('NOT_FOUND');
      if (statusOf(row, now) !== 'PENDING')
        throw new AppError('CONFLICT', 'This invitation is no longer open');
      await tx.staffInvitation.update({ where: { id }, data: { revokedAt: now } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'admin.staff.invite_revoke',
        resourceType: 'staff_invitation',
        resourceId: id,
        outcome: 'SUCCESS',
        changes: { email: row.email, roleKey: row.roleKey },
        ...clientAudit(client),
      });
      return { id, status: 'REVOKED' as InvitationStatus };
    });
  }

  /** What the invitation page shows before the person chooses a password. */
  async lookup(token: string) {
    const row = await this.prisma.staffInvitation.findUnique({ where: { tokenHash: sha256Hex(token) } });
    if (!row || statusOf(row, this.clock.now()) !== 'PENDING') throw new AppError('STAFF_INVITE_INVALID');
    return {
      email: row.email,
      roleKey: row.roleKey,
      roleName: roleName(row.roleKey),
      expiresAt: row.expiresAt,
    };
  }

  /** Creates the staff account from the link, once. Returns the authenticator key, once. */
  async accept(input: { token: string; password: string }, client: ClientInfo) {
    const tokenHash = sha256Hex(input.token);
    const totpSecret = authenticator.generateSecret(20);
    const passwordHash = await this.hasher.hash(input.password);

    const email = await this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff:invite-accept:${tokenHash}`}))`;
      const now = this.clock.now();
      const row = await tx.staffInvitation.findUnique({
        where: { tokenHash },
        include: { createdBy: { select: { status: true } } },
      });
      if (!row || statusOf(row, now) !== 'PENDING') throw new AppError('STAFF_INVITE_INVALID');
      // The link works only while the person who sent it may still send it.
      const inviterOk =
        row.createdBy.status === 'ACTIVE' &&
        (await this.permissions.permissionsOf(row.createdById)).has('staff:manage');
      if (!inviterOk) throw new AppError('STAFF_INVITE_INVALID');
      if (await tx.user.findUnique({ where: { email: row.email }, select: { id: true } })) {
        throw new AppError('CONFLICT', 'An account with this email already exists');
      }
      const role = await tx.role.findUniqueOrThrow({ where: { key: row.roleKey } });
      const user = await tx.user.create({
        data: { kind: 'STAFF', email: row.email, status: 'ACTIVE', preferredLocale: 'en' },
      });
      await tx.userCredential.create({
        data: {
          userId: user.id,
          passwordHash,
          totpSecretEnc: this.cipher.encrypt(totpSecret, totpAad(user.id)),
          failedPinAttempts: 0,
        },
      });
      await tx.userRole.create({ data: { userId: user.id, roleId: role.id, grantedById: row.createdById } });
      await tx.staffInvitation.update({ where: { id: row.id }, data: { usedAt: now, usedById: user.id } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'admin.staff.invite_accept',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { role: row.roleKey, invitationId: row.id, invitedBy: row.createdById },
        ...clientAudit(client),
      });
      return row.email;
    });

    return {
      email,
      totpUri: authenticator.keyuri(email, 'Digital Ekub Admin', totpSecret),
      totpSecret,
    };
  }

  // ------------------------------------------------------------------ self sign-up

  /** Creates an inactive staff account with no role. Returns the authenticator key, once. */
  async signup(input: { email: string; password: string }, client: ClientInfo) {
    const email = input.email.trim().toLowerCase();
    const totpSecret = authenticator.generateSecret(20);
    const passwordHash = await this.hasher.hash(input.password);

    await this.prisma.inTransaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff:signup'))`;
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
        throw new AppError('CONFLICT', 'An account with this email already exists');
      }
      const waiting = await tx.user.count({ where: { kind: 'STAFF', status: 'PENDING_VERIFICATION' } });
      if (waiting >= MAX_PENDING_SIGNUPS) throw new AppError('STAFF_SIGNUP_FULL');
      const user = await tx.user.create({
        data: { kind: 'STAFF', email, status: 'PENDING_VERIFICATION', preferredLocale: 'en' },
      });
      await tx.userCredential.create({
        data: {
          userId: user.id,
          passwordHash,
          totpSecretEnc: this.cipher.encrypt(totpSecret, totpAad(user.id)),
          failedPinAttempts: 0,
        },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'admin.staff.signup',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { email },
        ...clientAudit(client),
      });
    });

    return {
      email,
      totpUri: authenticator.keyuri(email, 'Digital Ekub Admin', totpSecret),
      totpSecret,
    };
  }

  async listSignups() {
    const rows = await this.prisma.user.findMany({
      where: { kind: 'STAFF', status: 'PENDING_VERIFICATION' },
      orderBy: { createdAt: 'asc' },
      take: MAX_PENDING_SIGNUPS,
      select: { id: true, email: true, createdAt: true },
    });
    return { items: rows.map((r) => ({ id: r.id, email: r.email ?? '', createdAt: r.createdAt })) };
  }

  /** Turns a waiting sign-up into a working staff account with one working role. */
  async approveSignup(staff: Principal, userId: string, input: { roleKey: string }, client: ClientInfo) {
    if (!INVITABLE_ROLES.includes(input.roleKey)) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Approval gives a working staff role; a Super administrator needs the two-person role approval',
      );
    }
    return this.prisma.inTransaction(async (tx) => {
      const user = await this.waitingSignup(tx, userId);
      const role = await tx.role.findUniqueOrThrow({ where: { key: input.roleKey } });
      await tx.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } });
      await tx.userRole.create({ data: { userId: user.id, roleId: role.id, grantedById: staff.userId } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'admin.staff.signup_approve',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { email: user.email, role: input.roleKey },
        ...clientAudit(client),
      });
      await this.permissions.invalidate(user.id);
      return {
        id: user.id,
        email: user.email ?? '',
        roleKey: input.roleKey,
        roleName: roleName(input.roleKey),
      };
    });
  }

  /** Refuses a waiting sign-up: the account is closed and its email freed. */
  async rejectSignup(staff: Principal, userId: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const user = await this.waitingSignup(tx, userId);
      const now = this.clock.now();
      await tx.userCredential.delete({ where: { userId: user.id } });
      await tx.user.update({
        where: { id: user.id },
        data: { status: 'DELETED', email: null, anonymisedAt: now },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'admin.staff.signup_reject',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { email: user.email },
        ...clientAudit(client),
      });
      return { id: user.id, status: 'REJECTED' as const };
    });
  }

  private async waitingSignup(tx: Prisma.TransactionClient, userId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff:signup:${userId}`}))`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, kind: true, status: true },
    });
    if (!user || user.kind !== 'STAFF') throw new AppError('NOT_FOUND');
    if (user.status !== 'PENDING_VERIFICATION')
      throw new AppError('CONFLICT', 'This sign-up was already decided');
    return user;
  }
}

function statusOf(
  r: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
  now: Date,
): InvitationStatus {
  if (r.usedAt) return 'USED';
  if (r.revokedAt) return 'REVOKED';
  if (r.expiresAt <= now) return 'EXPIRED';
  return 'PENDING';
}
