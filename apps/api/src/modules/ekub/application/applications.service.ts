import { Injectable } from '@nestjs/common';
import { trustForUsers } from '../../../common/domain/trust';
import { ApplicationStatus, EkubGroup, EkubRuleVersion, MembershipApplication, Prisma } from '@prisma/client';
import { ageInYears, kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addDays, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import type { MembershipRequirements } from '../domain/rules';
import { LIVE_MEMBERSHIP, OPEN_APPLICATION } from '../domain/state-machines';
import { displayNameOf, GroupAccess, isUuid } from './group-access';
import { ReferralsService } from './referrals.service';
import { MembershipEngine } from './membership-engine';

export interface EligibilityCheck {
  code: string;
  passed: boolean;
  message: string;
}

const OPEN: ApplicationStatus[] = [...OPEN_APPLICATION];
type Db = Tx | PrismaService;

/** Live memberships a member may hold at once (applications and invitations). */
export const MAX_LIVE_MEMBERSHIPS = 10;

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly referrals: ReferralsService,
  ) {}

  /** A group strangers may apply to: public, verified, recruiting (or full: waitlist). */
  isDiscoverable(group: EkubGroup): boolean {
    return (
      this.config.get('PUBLIC_EKUB_ENABLED') &&
      group.visibility === 'PUBLIC' &&
      group.verificationStatus === 'VERIFIED' &&
      (group.status === 'RECRUITING' || group.status === 'READY')
    );
  }

  /** Only user-actionable checks; internal risk blocks are reported generically. */
  async eligibility(userId: string, group: EkubGroup, rules: EkubRuleVersion, db: Db = this.prisma) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { profile: true } });
    const [member, liveCount, openApps, blocking] = await Promise.all([
      db.membership.count({ where: { groupId: group.id, userId, status: { in: LIVE_MEMBERSHIP } } }),
      db.membership.count({ where: { userId, status: { in: LIVE_MEMBERSHIP } } }),
      db.membershipApplication.count({
        where: { applicantId: userId, status: { in: OPEN }, groupId: { not: group.id } },
      }),
      db.riskEvent.count({
        where: { subjectUserId: userId, isBlocking: true, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      }),
    ]);
    const req = rules.membershipRequirements as MembershipRequirements;
    const dob = user.profile?.dateOfBirth;
    const checks: EligibilityCheck[] = [
      { code: 'ACCOUNT_ACTIVE', passed: user.status === 'ACTIVE', message: 'Your account must be active.' },
      {
        code: 'KYC_LEVEL',
        passed: kycAtLeast(user.kycLevel, rules.minKycLevel),
        message: `Identity verification level ${rules.minKycLevel} is required.`,
      },
      {
        code: 'NOT_ALREADY_MEMBER',
        passed: member === 0,
        message: 'You are already a member of this group.',
      },
      {
        code: 'ACTIVE_GROUP_LIMIT',
        passed: liveCount < MAX_LIVE_MEMBERSHIPS,
        message: `You can be in at most ${MAX_LIVE_MEMBERSHIPS} groups at a time.`,
      },
      {
        code: 'OPEN_APPLICATION_LIMIT',
        passed: openApps < this.config.get('APPLICATION_MAX_OPEN'),
        message: `You can have at most ${this.config.get('APPLICATION_MAX_OPEN')} open applications.`,
      },
    ];
    if (req?.minAge) {
      checks.push({
        code: 'MINIMUM_AGE',
        passed: !!dob && ageInYears(dob, this.clock.now()) >= req.minAge,
        message: `Members must be at least ${req.minAge} years old.`,
      });
    }
    if (blocking > 0) {
      checks.push({
        code: 'NOT_ELIGIBLE_CONTACT_SUPPORT',
        passed: false,
        message: 'Please contact support.',
      });
    }
    return { eligible: checks.every((c) => c.passed), checks };
  }

  async submit(
    principal: Principal,
    groupId: string,
    input: { message?: string; agreementHash: string; ref?: string },
    client: ClientInfo,
  ) {
    if (!isUuid(groupId)) throw new AppError('NOT_FOUND');
    return this.prisma.inTransaction(async (tx) => {
      const { group, rules } = await this.engine.lockGroup(tx, groupId);
      if (!this.isDiscoverable(group)) throw new AppError('NOT_FOUND');
      if (input.agreementHash !== rules.agreementHash) {
        throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, { currentHash: rules.agreementHash });
      }
      const existing = await tx.membershipApplication.findFirst({
        where: { groupId, applicantId: principal.userId, status: { in: OPEN } },
        select: { id: true },
      });
      if (existing) throw new AppError('APPLICATION_ALREADY_OPEN');
      const result = await this.eligibility(principal.userId, group, rules, tx);
      const failed = (code: string) => result.checks.some((c) => c.code === code && !c.passed);
      if (failed('NOT_ALREADY_MEMBER')) throw new AppError('ALREADY_MEMBER');
      if (failed('OPEN_APPLICATION_LIMIT')) throw new AppError('APPLICATION_LIMIT_REACHED');
      if (!result.eligible)
        throw new AppError('NOT_ELIGIBLE', undefined, { checks: result.checks.filter((c) => !c.passed) });

      const full = (await this.engine.liveCount(tx, groupId)) >= rules.maxMembers;
      const waitlistPosition = full
        ? ((
            await tx.membershipApplication.aggregate({
              where: { groupId, status: 'WAITLISTED' },
              _max: { waitlistPosition: true },
            })
          )._max.waitlistPosition ?? 0) + 1
        : null;
      const app = await tx.membershipApplication.create({
        data: {
          groupId,
          applicantId: principal.userId,
          status: full ? 'WAITLISTED' : 'SUBMITTED',
          message: input.message?.trim() || null,
          eligibilitySnapshot: {
            checks: result.checks,
            agreementHash: input.agreementHash,
          } as unknown as Prisma.InputJsonValue,
          waitlistPosition,
          expiresAt: addDays(this.clock.now(), this.config.get('APPLICATION_TTL_DAYS')),
        },
      });
      // A shared link carried someone's referral code: they brought this applicant in.
      const referrer = this.referrals.userOf(input.ref);
      if (referrer) {
        await this.referrals.recordJoin(tx, {
          referrerUserId: referrer,
          referredUserId: principal.userId,
          groupId,
        });
      }
      await this.outbox.add(tx, {
        aggregateType: 'membership_application',
        aggregateId: app.id,
        eventType: 'membership.applied',
        payload: { groupId, applicantId: principal.userId, waitlisted: full },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'application.submitted',
        resourceType: 'membership_application',
        resourceId: app.id,
        groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return applicationView(app, group.name);
    });
  }

  async listForGroup(
    principal: Principal,
    groupId: string,
    q: { status?: ApplicationStatus; limit: number; cursor?: string },
  ) {
    await this.access.member(groupId, principal.userId, {
      roles: ['ORGANIZER', 'GROUP_ADMIN'],
      statuses: LIVE_MEMBERSHIP,
    });
    return this.page({ groupId }, q);
  }

  /** Staff review applicants of a company-run Ekub (KYC level, trust, past Ekubs). */
  async staffListForGroup(
    groupId: string,
    q: { status?: ApplicationStatus; limit: number; cursor?: string },
  ) {
    const group = await this.prisma.ekubGroup.findUnique({ where: { id: groupId } });
    if (!group?.managedByPlatform) throw new AppError('NOT_FOUND');
    return this.page({ groupId }, q);
  }

  /** Staff: applicants of every company-run Ekub in one list, oldest first, each with its Ekub. */
  async staffListAll(q: { status?: ApplicationStatus; limit: number; cursor?: string }) {
    return this.page({ group: { managedByPlatform: true } }, q);
  }

  private async page(
    scope: Prisma.MembershipApplicationWhereInput,
    q: { status?: ApplicationStatus; limit: number; cursor?: string },
  ) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.membershipApplication.findMany({
      where: { ...scope, ...(q.status && { status: q.status }), ...(after && { id: { gt: after.id } }) },
      orderBy: { id: 'asc' },
      take: q.limit + 1,
      include: {
        applicant: { select: { kycLevel: true, profile: true } },
        group: { select: { name: true } },
      },
    });
    const completed = await this.prisma.membership.groupBy({
      by: ['userId'],
      where: { userId: { in: rows.map((r) => r.applicantId) }, status: 'COMPLETED' },
      _count: { _all: true },
    });
    const trust = await trustForUsers(
      this.prisma,
      rows.map((r) => r.applicantId),
    );
    return toPage(
      rows,
      q.limit,
      (r) => ({
        id: r.id,
        groupId: r.groupId,
        groupName: r.group.name,
        status: r.status,
        waitlistPosition: r.waitlistPosition,
        message: r.message,
        submittedAt: r.createdAt,
        // No phone number until approved (docs/05 §6).
        applicant: {
          displayName: displayNameOf(r.applicant.profile),
          kycLevel: r.applicant.kycLevel,
          verified: r.applicant.kycLevel === 'L2_VERIFIED',
          groupsCompleted: completed.find((c) => c.userId === r.applicantId)?._count._all ?? 0,
          trust: trust.get(r.applicantId)!,
        },
      }),
      (r) => ({ id: r.id }),
    );
  }

  async listMine(principal: Principal, q: { limit: number; cursor?: string }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.membershipApplication.findMany({
      where: { applicantId: principal.userId, ...(after && { id: { lt: after.id } }) },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
      include: { group: { select: { name: true } } },
    });
    return toPage(
      rows,
      q.limit,
      (r) => applicationView(r, r.group.name),
      (r) => ({ id: r.id }),
    );
  }

  /** `asStaff`: a staff member deciding for a company-run Ekub. */
  async approve(principal: Principal, applicationId: string, client: ClientInfo, asStaff = false) {
    const app0 = await this.find(applicationId);
    const actorType = asStaff ? ('STAFF' as const) : ('CUSTOMER' as const);
    return this.prisma.inTransaction(async (tx) => {
      await this.reviewer(tx, app0.groupId, principal.userId, asStaff);
      const { group, rules } = await this.engine.lockGroup(tx, app0.groupId);
      const app = await tx.membershipApplication.findUniqueOrThrow({ where: { id: applicationId } });
      if (!OPEN.includes(app.status)) throw new AppError('APPLICATION_NOT_PENDING');
      if (group.status === 'READY') throw new AppError('GROUP_FULL');
      if (group.status !== 'RECRUITING') throw new AppError('GROUP_NOT_RECRUITING');
      const result = await this.eligibility(app.applicantId, group, rules, tx);
      if (!result.eligible) {
        throw new AppError('APPLICANT_NO_LONGER_ELIGIBLE', undefined, {
          checks: result.checks.filter((c) => !c.passed),
        });
      }
      // Marked approved first so the waitlisting that follows a full group skips it.
      const approved = await tx.membershipApplication.update({
        where: { id: app.id },
        data: {
          status: 'APPROVED',
          reviewedById: principal.userId,
          reviewedAt: this.clock.now(),
          waitlistPosition: null,
        },
      });
      const membership = await this.engine.join(tx, {
        group,
        rules,
        userId: app.applicantId,
        source: 'APPLICATION',
        applicationId: app.id,
        actor: { type: actorType, id: principal.userId },
      });
      await this.outbox.add(tx, {
        aggregateType: 'membership_application',
        aggregateId: app.id,
        eventType: 'membership.approved',
        payload: { groupId: group.id, applicantId: app.applicantId, membershipId: membership.id },
      });
      await this.audit.record(tx, {
        actorType,
        actorId: principal.userId,
        action: 'application.approved',
        resourceType: 'membership_application',
        resourceId: app.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return applicationView(approved, group.name);
    });
  }

  async reject(
    principal: Principal,
    applicationId: string,
    input: { reasonCode: string; note?: string },
    client: ClientInfo,
    asStaff = false,
  ) {
    const app0 = await this.find(applicationId);
    return this.prisma.inTransaction(async (tx) => {
      await this.reviewer(tx, app0.groupId, principal.userId, asStaff);
      const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: app0.groupId } });
      const updated = await tx.membershipApplication.updateMany({
        where: { id: applicationId, status: { in: OPEN } },
        data: {
          status: 'REJECTED',
          reviewedById: principal.userId,
          reviewedAt: this.clock.now(),
          decisionReasonCode: input.reasonCode,
          waitlistPosition: null,
        },
      });
      if (updated.count !== 1) throw new AppError('APPLICATION_NOT_PENDING');
      await this.outbox.add(tx, {
        aggregateType: 'membership_application',
        aggregateId: applicationId,
        eventType: 'membership.rejected',
        payload: { groupId: group.id, applicantId: app0.applicantId, reasonCode: input.reasonCode },
      });
      await this.audit.record(tx, {
        actorType: asStaff ? 'STAFF' : 'CUSTOMER',
        actorId: principal.userId,
        action: 'application.rejected',
        resourceType: 'membership_application',
        resourceId: applicationId,
        groupId: group.id,
        outcome: 'SUCCESS',
        reason: input.reasonCode,
        changes: input.note ? { note: input.note } : null,
        ...clientAudit(client),
      });
      return applicationView(
        await tx.membershipApplication.findUniqueOrThrow({ where: { id: applicationId } }),
        group.name,
      );
    });
  }

  async withdraw(principal: Principal, applicationId: string, client: ClientInfo) {
    const app0 = await this.find(applicationId);
    if (app0.applicantId !== principal.userId) throw new AppError('NOT_FOUND');
    return this.prisma.inTransaction(async (tx) => {
      const updated = await tx.membershipApplication.updateMany({
        where: { id: applicationId, status: { in: OPEN } },
        data: { status: 'WITHDRAWN', waitlistPosition: null },
      });
      if (updated.count !== 1) throw new AppError('APPLICATION_NOT_PENDING');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'application.withdrawn',
        resourceType: 'membership_application',
        resourceId: applicationId,
        groupId: app0.groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      const group = await tx.ekubGroup.findUniqueOrThrow({
        where: { id: app0.groupId },
        select: { name: true },
      });
      return applicationView(
        await tx.membershipApplication.findUniqueOrThrow({ where: { id: applicationId } }),
        group.name,
      );
    });
  }

  private async find(id: string): Promise<MembershipApplication> {
    const app = await this.prisma.membershipApplication.findUnique({ where: { id } });
    if (!app) throw new AppError('NOT_FOUND');
    return app;
  }

  /** Managers of the group decide; staff only for a company-run Ekub. Anyone else sees 404. */
  private async reviewer(tx: Tx, groupId: string, userId: string, asStaff: boolean): Promise<void> {
    if (asStaff) {
      const group = await tx.ekubGroup.findUnique({
        where: { id: groupId },
        select: { managedByPlatform: true },
      });
      if (!group?.managedByPlatform) throw new AppError('NOT_FOUND');
      return;
    }
    await this.manager(tx, groupId, userId);
  }

  private async manager(tx: Tx, groupId: string, userId: string): Promise<void> {
    await this.access
      .member(groupId, userId, { roles: ['ORGANIZER', 'GROUP_ADMIN'], statuses: LIVE_MEMBERSHIP })
      .catch((e: unknown) => {
        throw e instanceof AppError && e.code === 'FORBIDDEN' ? new AppError('NOT_FOUND') : e;
      });
    void tx;
  }
}

function applicationView(a: MembershipApplication, groupName: string) {
  return {
    id: a.id,
    groupId: a.groupId,
    groupName,
    status: a.status,
    waitlistPosition: a.waitlistPosition,
    message: a.message,
    decisionReasonCode: a.decisionReasonCode,
    expiresAt: a.expiresAt,
    createdAt: a.createdAt,
  };
}
