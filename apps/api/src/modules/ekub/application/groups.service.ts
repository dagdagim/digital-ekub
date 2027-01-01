import { Injectable } from '@nestjs/common';
import {
  EkubGroup,
  GroupStatus,
  GroupVisibility,
  MembershipRole,
  OperatingMode,
  Prisma,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { assertVersion } from '../../../common/http/etag';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { PermissionService } from '../../access-control/application/permission.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { COUNTED_GROUP_STATUSES, EntitlementsService } from '../../users/application/entitlements.service';
import {
  agreementHash,
  changedRuleFields,
  mergeRules,
  rulesFromRow,
  RulesApiInput,
  RulesInput,
  RulesSpec,
  rulesToColumns,
  validateRules,
} from '../domain/rules';
import { LIVE_MEMBERSHIP, PRE_ACTIVATION, TERMINAL_GROUP } from '../domain/state-machines';
import { GroupAccess, isUuid, VISIBLE_MEMBERSHIP } from './group-access';
import { GroupViews } from './group-view';
import { Actor, MembershipEngine } from './membership-engine';
import { OrganizerAgreementService } from './organizer-agreement.service';
import { PlatformFeesReader } from './platform-fees.reader';
import { ReceivingAccounts } from './receiving-accounts';
import { RulesPolicy } from './rules-policy';
import { goalColumns } from '../domain/goal';

/** The most members a company-run Ekub may have (no plan applies to it). */
export const MANAGED_MAX_MEMBERS = 500;

export interface CreateGroupInput {
  name: string;
  description?: string;
  visibility: GroupVisibility;
  operatingMode: OperatingMode;
  rules: RulesApiInput;
  goal?: GoalInput;
}

export interface GoalInput {
  name: string;
  amount: string;
}

export interface UpdateGroupInput {
  name?: string;
  description?: string | null;
  rules?: RulesApiInput;
  /** Organizer only; null removes the goal. */
  goal?: GoalInput | null;
}

export interface PositionsInput {
  assignments?: Array<{ membershipId: string; position: number }>;
  order?: 'JOIN_ORDER';
}

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TERMINAL = TERMINAL_GROUP;

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly access: GroupAccess,
    private readonly views: GroupViews,
    private readonly engine: MembershipEngine,
    private readonly policy: RulesPolicy,
    private readonly entitlements: EntitlementsService,
    private readonly permissions: PermissionService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly clock: Clock,
    private readonly receiving: ReceivingAccounts,
    private readonly fees: PlatformFeesReader,
    private readonly agreement: OrganizerAgreementService,
  ) {}

  /**
   * Who may run an Ekub that collects this way (docs/17 D-22, 2026-12-31): members paying the
   * organizer or each round's winner need the organizer on a paid plan; members paying the
   * Digital Ekub account need the organizer to have accepted the current organizer agreement,
   * with the commission in it. Ekubs already running are left alone when a plan lapses.
   */
  private async assertMayCollect(
    tx: Tx,
    organizerId: string,
    collector: RulesSpec['contributionCollector'],
    tier?: string,
  ): Promise<void> {
    if (collector === 'COMPANY') return this.agreement.assertAccepted(tx, organizerId);
    if (collector === 'ORGANIZER' || collector === 'RECIPIENT_DIRECT') {
      const plan = tier ?? (await this.entitlements.of(organizerId, tx)).tier;
      if (plan === 'FREE')
        throw new AppError('SUBSCRIPTION_REQUIRED', undefined, { contributionCollector: collector });
    }
  }

  /**
   * In a public Ekub strangers pay in, so members' money goes to Digital Ekub (the company
   * account, checked by Finance staff, or the in-app wallet), never to the organizer who opened it.
   * Private Ekubs keep every choice.
   */
  private assertPublicCollector(visibility: GroupVisibility, collector: RulesSpec['contributionCollector']) {
    if (visibility === 'PUBLIC' && collector !== 'COMPANY' && collector !== 'PLATFORM') {
      throw new AppError('VALIDATION_FAILED', 'In a public Ekub members pay the Digital Ekub account', {}, [
        { field: 'rules.contributionCollector', code: 'PUBLIC_EKUB_COMPANY_ONLY' },
      ]);
    }
  }

  /**
   * A company-managed Ekub holds members' money in company accounts, so it is offered only where
   * the deployment switched it on: by itself (transfers outside the app, checked by Finance) or
   * with custody. Its members agree to the platform's current rates, copied into the rules.
   */
  private async withPlatformFees(tx: Tx, spec: RulesSpec, organizerId: string): Promise<RulesSpec> {
    if (spec.contributionCollector !== 'COMPANY') return spec;
    if (!this.config.get('COMPANY_ACCOUNT_EKUBS_ENABLED') && !this.config.get('CUSTODY_ENABLED')) {
      throw new AppError('OPERATING_MODE_NOT_AVAILABLE', 'Company-managed Ekubs are not available yet');
    }
    return { ...spec, platformFees: await this.fees.forCompanyEkub(organizerId, tx) };
  }

  /** API rules with the receiving account resolved against the organizer's payout accounts. */
  private async rulesIn(tx: Tx, organizerId: string, input: RulesApiInput): Promise<RulesInput> {
    const { payTo, ...rest } = input;
    const resolved = await this.receiving.resolvePayTo(tx, organizerId, payTo);
    return { ...rest, ...(resolved !== undefined ? { payTo: resolved } : {}) };
  }

  async create(principal: Principal, input: CreateGroupInput, client: ClientInfo) {
    if (input.visibility === 'PUBLIC' && !this.config.get('PUBLIC_EKUB_ENABLED'))
      throw new AppError('PUBLIC_EKUB_DISABLED');
    if (input.operatingMode !== 'TRACKING' && !this.config.get('CUSTODY_ENABLED')) {
      throw new AppError('OPERATING_MODE_NOT_AVAILABLE');
    }
    const actor: Actor = { type: 'CUSTOMER', id: principal.userId };
    const goal = input.goal ? goalColumns(input.goal) : null;
    return this.prisma.inTransaction(async (tx) => {
      // Serialises this organizer's creations so the plan limit cannot be raced.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id: principal.userId } });
      if (user.status !== 'ACTIVE') throw new AppError('FORBIDDEN', 'Account cannot organize groups');
      if (!kycAtLeast(user.kycLevel, 'L1_BASIC')) {
        throw new AppError('KYC_LEVEL_INSUFFICIENT', undefined, { requiredLevel: 'L1_BASIC' });
      }
      const ent = await this.entitlements.of(user.id, tx);
      if (input.visibility === 'PUBLIC') {
        const perms = await this.permissions.permissionsOf(user.id);
        if (!perms.has('ekub:create_public'))
          throw new AppError('FORBIDDEN', 'Verified organizer role required');
        if (!kycAtLeast(user.kycLevel, 'L2_VERIFIED')) {
          throw new AppError('KYC_LEVEL_INSUFFICIENT', undefined, { requiredLevel: 'L2_VERIFIED' });
        }
        if (!ent.publicGroups)
          throw new AppError('PLAN_LIMIT_REACHED', 'Your plan does not include public groups');
      }
      const spec = await this.withPlatformFees(
        tx,
        mergeRules(null, await this.rulesIn(tx, user.id, input.rules)),
        user.id,
      );
      this.assertPublicCollector(input.visibility, spec.contributionCollector);
      const active = await tx.ekubGroup.count({
        where: { organizerId: user.id, status: { in: [...COUNTED_GROUP_STATUSES] } },
      });
      if (active >= ent.maxActiveGroups) {
        throw new AppError('PLAN_LIMIT_REACHED', undefined, { maxActiveGroups: ent.maxActiveGroups });
      }
      validateRules(
        spec,
        this.policy.context(
          input.operatingMode,
          ent.maxMembersPerGroup,
          true,
          await this.receiving.companyAccountActive(tx),
          ent.maxPotPerRound,
        ),
      );
      await this.assertMayCollect(tx, user.id, spec.contributionCollector, ent.tier);

      const group = await tx.ekubGroup.create({
        data: {
          referenceCode: await this.referenceCode(tx),
          name: input.name.trim(),
          description: input.description?.trim() || null,
          visibility: input.visibility,
          operatingMode: input.operatingMode,
          organizerId: user.id,
          ...(goal ?? {}),
        },
      });
      const rules = await tx.ekubRuleVersion.create({
        data: {
          ...rulesToColumns(spec),
          groupId: group.id,
          version: 1,
          status: 'DRAFT',
          agreementHash: agreementHash(group.id, 1, spec),
          createdById: user.id,
        },
      });
      const withRules = await tx.ekubGroup.update({
        where: { id: group.id },
        data: { currentRuleVersionId: rules.id },
      });
      const membership = await this.engine.join(tx, {
        group: withRules,
        rules,
        userId: user.id,
        role: 'ORGANIZER',
        source: 'FOUNDER',
        actor,
      });
      await this.outbox.add(tx, {
        aggregateType: 'group',
        aggregateId: group.id,
        eventType: 'group.created',
        payload: { organizerId: user.id, visibility: group.visibility },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'ekub.created',
        resourceType: 'ekub_group',
        resourceId: group.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        changes: {
          visibility: group.visibility,
          operatingMode: group.operatingMode,
          rulesHash: rules.agreementHash,
        },
        ...clientAudit(client),
      });
      const fresh = await tx.ekubGroup.findUniqueOrThrow({ where: { id: group.id } });
      return this.views.memberView(fresh, rules, membership, tx);
    });
  }

  async list(
    userId: string,
    q: { role?: MembershipRole; status?: GroupStatus; limit: number; cursor?: string },
  ) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.membership.findMany({
      where: {
        userId,
        status: { in: VISIBLE_MEMBERSHIP },
        ...(q.role && { role: q.role }),
        ...(q.status && { group: { status: q.status } }),
        ...(after && { groupId: { lt: after.id } }),
      },
      orderBy: { groupId: 'desc' },
      take: q.limit + 1,
      include: {
        group: { include: { currentRuleVersion: true } },
        payoutPositions: { select: { position: true } },
      },
    });
    return toPage(
      rows,
      q.limit,
      (m) => {
        const r = m.group.currentRuleVersion!;
        return {
          id: m.group.id,
          referenceCode: m.group.referenceCode,
          name: m.group.name,
          visibility: m.group.visibility,
          status: m.group.status,
          operatingMode: m.group.operatingMode,
          contribution: Money.ofSantim(r.contributionAmount).toJSON(),
          frequency: r.frequency,
          maxMembers: r.maxMembers,
          memberCount: m.group.memberCount,
          startDate: r.startDate.toISOString().slice(0, 10),
          myMembership: {
            id: m.id,
            role: m.role,
            status: m.status,
            position: m.payoutPositions[0]?.position ?? null,
          },
        };
      },
      (m) => ({ id: m.groupId }),
    );
  }

  /** Members get the member view; a pending applicant or direct invitee gets a preview; others 404. */
  async get(userId: string, groupId: string) {
    if (!isUuid(groupId)) throw new AppError('NOT_FOUND');
    const membership = await this.prisma.membership.findFirst({
      where: { groupId, userId, status: { in: VISIBLE_MEMBERSHIP } },
      orderBy: { createdAt: 'desc' },
    });
    const group = await this.prisma.ekubGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new AppError('NOT_FOUND');
    const rules = await this.prisma.ekubRuleVersion.findUniqueOrThrow({
      where: { id: group.currentRuleVersionId! },
    });
    if (membership) return this.views.memberView(group, rules, membership);

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { phoneE164: true },
    });
    const [application, invitation] = await Promise.all([
      this.prisma.membershipApplication.findFirst({
        where: { groupId, applicantId: userId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] } },
        select: { id: true },
      }),
      this.prisma.invitation.findFirst({
        where: {
          groupId,
          channel: 'DIRECT',
          status: 'PENDING',
          OR: [{ inviteeUserId: userId }, ...(user.phoneE164 ? [{ inviteePhoneE164: user.phoneE164 }] : [])],
        },
        select: { id: true },
      }),
    ]);
    if (application || invitation) return this.views.previewView(group, rules);
    throw new AppError('NOT_FOUND');
  }

  async update(
    principal: Principal,
    groupId: string,
    expectedVersion: number,
    input: UpdateGroupInput,
    client: ClientInfo,
  ) {
    const actor: Actor = { type: 'CUSTOMER', id: principal.userId };
    return this.prisma.inTransaction(async (tx) => {
      const ctx = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER', 'GROUP_ADMIN'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      const { group, membership } = ctx;
      assertVersion(expectedVersion, group.version);
      if (
        membership.role === 'GROUP_ADMIN' &&
        (input.name !== undefined || input.rules || input.goal !== undefined)
      ) {
        throw new AppError('FORBIDDEN', 'Group admins may edit the description only');
      }
      if (TERMINAL.includes(group.status)) throw new AppError('INVALID_GROUP_STATE');

      const changed: string[] = [];
      if (input.rules && Object.keys(input.rules).length) {
        if (!['DRAFT', 'RECRUITING', 'READY'].includes(group.status)) {
          throw new AppError(
            group.status === 'PENDING_REVIEW' ? 'INVALID_GROUP_STATE' : 'RULES_LOCKED_USE_PROPOSAL',
          );
        }
        const base = rulesFromRow(ctx.rules);
        const next = await this.withPlatformFees(
          tx,
          mergeRules(base, await this.rulesIn(tx, group.organizerId, input.rules)),
          group.organizerId,
        );
        const fields = changedRuleFields(base, next);
        if (fields.includes('contributionCollector'))
          this.assertPublicCollector(group.visibility, next.contributionCollector);
        if (fields.length) {
          const live = await this.engine.liveCount(tx, group.id);
          if (next.maxMembers < live) {
            throw new AppError('VALIDATION_FAILED', undefined, {}, [
              { field: 'rules.maxMembers', code: 'BELOW_MEMBER_COUNT' },
            ]);
          }
          const ent = await this.entitlements.of(group.organizerId, tx);
          validateRules(
            next,
            this.policy.context(
              group.operatingMode,
              ent.maxMembersPerGroup,
              true,
              await this.receiving.companyAccountActive(tx),
              ent.maxPotPerRound,
            ),
          );
          if (next.contributionCollector !== base.contributionCollector) {
            await this.assertMayCollect(tx, group.organizerId, next.contributionCollector, ent.tier);
          }
          await tx.ekubRuleVersion.update({
            where: { id: ctx.rules.id },
            data: {
              ...rulesToColumns(next),
              agreementHash: agreementHash(group.id, ctx.rules.version, next),
            },
          });
          if (fields.includes('payoutAllocationMethod') || fields.includes('maxMembers')) {
            await this.resetPositions(tx, group, next.payoutAllocationMethod === 'PREDETERMINED_ROTATION');
          }
          await this.engine.resetConfirmations(tx, group.id, 'RULES_CHANGED', actor);
          changed.push(...fields.map((f) => `rules.${f}`));
        }
      }
      if (input.name !== undefined && input.name.trim() !== group.name) changed.push('name');
      // The goal is informational (no money moves on it), so it may change at any live stage.
      const goal = input.goal === undefined ? undefined : goalColumns(input.goal);
      if (goal && (goal.goalName !== group.goalName || goal.goalAmount !== group.goalAmount)) {
        changed.push('goal');
      }
      if (input.description !== undefined && (input.description?.trim() || null) !== group.description) {
        changed.push('description');
      }
      await tx.ekubGroup.update({
        where: { id: group.id },
        data: {
          ...(input.name !== undefined && { name: input.name.trim() }),
          ...(input.description !== undefined && { description: input.description?.trim() || null }),
          ...(goal ?? {}),
          version: { increment: 1 },
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.updated',
        resourceType: 'ekub_group',
        resourceId: group.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        changes: { fields: changed },
        ...clientAudit(client),
      });
      return this.reload(tx, group.id, membership.id);
    });
  }

  // ---------------------------------------------------------------- company-run Ekubs

  /**
   * A public Ekub run by Digital Ekub: members pay the company, staff review applicants and pay
   * out. The creating admin is the organizer of record but not a member; turns follow the order
   * in which applicants are approved. It stays a draft until a second admin publishes it.
   */
  async createManaged(
    staff: Principal,
    input: Omit<CreateGroupInput, 'visibility' | 'operatingMode'>,
    client: ClientInfo,
  ) {
    if (!this.config.get('PUBLIC_EKUB_ENABLED')) throw new AppError('PUBLIC_EKUB_DISABLED');
    // Staff may open a goal Ekub too: members save towards one named target.
    const goal = input.goal ? goalColumns(input.goal) : null;
    return this.prisma.inTransaction(async (tx) => {
      const spec = await this.withPlatformFees(
        tx,
        mergeRules(
          null,
          await this.rulesIn(tx, staff.userId, {
            ...input.rules,
            contributionCollector: 'COMPANY',
            requiresJoinApproval: true,
            payoutAllocationMethod: 'PREDETERMINED_ROTATION',
            payTo: undefined,
          }),
        ),
        // Run by staff, who have no plan: the general commission.
        staff.userId,
      );
      validateRules(
        spec,
        this.policy.context(
          'TRACKING',
          MANAGED_MAX_MEMBERS,
          true,
          await this.receiving.companyAccountActive(tx),
        ),
      );
      const group = await tx.ekubGroup.create({
        data: {
          referenceCode: await this.referenceCode(tx),
          name: input.name.trim(),
          description: input.description?.trim() || null,
          visibility: 'PUBLIC',
          operatingMode: 'TRACKING',
          organizerId: staff.userId,
          managedByPlatform: true,
          ...(goal ?? {}),
        },
      });
      const rules = await tx.ekubRuleVersion.create({
        data: {
          ...rulesToColumns(spec),
          groupId: group.id,
          version: 1,
          status: 'DRAFT',
          agreementHash: agreementHash(group.id, 1, spec),
          createdById: staff.userId,
        },
      });
      await tx.ekubGroup.update({ where: { id: group.id }, data: { currentRuleVersionId: rules.id } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'ekub.company_created',
        resourceType: 'ekub_group',
        resourceId: group.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        changes: { rulesHash: rules.agreementHash, goal: goal ? input.goal : null },
        ...clientAudit(client),
      });
      return group.id;
    });
  }

  /** A second admin checks the rules and fees and lists it on Discover. */
  async publishManaged(staff: Principal, groupId: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ekub_groups WHERE id = ${groupId}::uuid FOR UPDATE`;
      const group = await tx.ekubGroup.findUnique({ where: { id: groupId } });
      if (!group?.managedByPlatform) throw new AppError('NOT_FOUND');
      if (group.organizerId === staff.userId) throw new AppError('MAKER_CHECKER_VIOLATION');
      if (group.status !== 'DRAFT') throw new AppError('INVALID_GROUP_STATE');
      if (!this.config.get('PUBLIC_EKUB_ENABLED')) throw new AppError('PUBLIC_EKUB_DISABLED');
      const rules = await tx.ekubRuleVersion.findUniqueOrThrow({
        where: { id: group.currentRuleVersionId! },
      });
      validateRules(
        rulesFromRow(rules),
        this.policy.context(
          'TRACKING',
          MANAGED_MAX_MEMBERS,
          true,
          await this.receiving.companyAccountActive(tx),
        ),
      );
      await this.engine.setStatus(tx, group, 'RECRUITING');
      await tx.ekubGroup.update({ where: { id: groupId }, data: { verificationStatus: 'VERIFIED' } });
      await this.engine.afterMembershipChange(tx, groupId);
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'ekub.company_published',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  async submit(principal: Principal, groupId: string, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const { group, rules, membership } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (group.status !== 'DRAFT') throw new AppError('INVALID_GROUP_STATE');
      // Drafts saved before public Ekubs became company-only must switch before review.
      this.assertPublicCollector(group.visibility, rules.contributionCollector);
      const ent = await this.entitlements.of(group.organizerId, tx);
      validateRules(
        rulesFromRow(rules),
        this.policy.context(
          group.operatingMode,
          ent.maxMembersPerGroup,
          true,
          await this.receiving.companyAccountActive(tx),
          ent.maxPotPerRound,
        ),
      );
      if (group.visibility === 'PUBLIC') {
        if (!this.config.get('PUBLIC_EKUB_ENABLED')) throw new AppError('PUBLIC_EKUB_DISABLED');
        await this.engine.setStatus(tx, group, 'PENDING_REVIEW');
        await tx.ekubGroup.update({ where: { id: group.id }, data: { verificationStatus: 'PENDING' } });
      } else {
        await this.engine.setStatus(tx, group, 'RECRUITING');
        await this.engine.afterMembershipChange(tx, group.id);
      }
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.submitted',
        resourceType: 'ekub_group',
        resourceId: group.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return this.reload(tx, group.id, membership.id);
    });
  }

  async cancel(principal: Principal, groupId: string, reason: string | undefined, client: ClientInfo) {
    return this.prisma.inTransaction(async (tx) => {
      const { group, membership } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (group.status === 'ACTIVE' || group.status === 'SUSPENDED')
        throw new AppError('GROUP_ALREADY_ACTIVE');
      if (!PRE_ACTIVATION.includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      await this.cancelInTx(tx, group, reason ?? 'ORGANIZER_CANCELLED', {
        type: 'CUSTOMER',
        id: principal.userId,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.cancelled',
        resourceType: 'ekub_group',
        resourceId: group.id,
        groupId: group.id,
        outcome: 'SUCCESS',
        reason: reason ?? null,
        ...clientAudit(client),
      });
      return this.reload(tx, group.id, membership.id);
    });
  }

  /** Pre-activation cancellation: nothing financial exists yet, so it is clean (docs/06 §2). */
  async cancelInTx(tx: Tx, group: EkubGroup, reason: string, actor: Actor): Promise<void> {
    await this.engine.setStatus(tx, group, 'CANCELLED', reason);
    const live = await tx.membership.findMany({
      where: { groupId: group.id, status: { in: LIVE_MEMBERSHIP } },
    });
    for (const m of live) {
      await tx.membership.update({
        where: { id: m.id },
        data: {
          status: 'EXITED',
          endedAt: this.clock.now(),
          endReason: 'GROUP_CANCELLED',
          version: { increment: 1 },
        },
      });
      await this.engine.event(tx, m.id, 'GROUP_CANCELLED', m.status, 'EXITED', actor, { reason });
    }
    await tx.payoutPosition.deleteMany({ where: { groupId: group.id, lockedAt: null } });
    await tx.invitation.updateMany({
      where: { groupId: group.id, status: 'PENDING' },
      data: { status: 'REVOKED', revokedAt: this.clock.now() },
    });
    await tx.membershipApplication.updateMany({
      where: { groupId: group.id, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] } },
      data: { status: 'EXPIRED', decisionReasonCode: 'GROUP_CANCELLED' },
    });
    await tx.ekubGroup.update({ where: { id: group.id }, data: { memberCount: 0 } });
  }

  async assignPositions(principal: Principal, groupId: string, input: PositionsInput, client: ClientInfo) {
    const actor: Actor = { type: 'CUSTOMER', id: principal.userId };
    return this.prisma.inTransaction(async (tx) => {
      const { group, rules } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (!['DRAFT', 'RECRUITING', 'READY'].includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      const live = await tx.membership.findMany({
        where: { groupId, status: { in: LIVE_MEMBERSHIP } },
        orderBy: { createdAt: 'asc' },
      });
      const joinOrder = input.order === 'JOIN_ORDER';
      if (joinOrder !== (rules.payoutAllocationMethod === 'PREDETERMINED_ROTATION')) {
        throw new AppError('POSITION_CONFLICT', 'Assignment method does not match the group rules', {
          payoutAllocationMethod: rules.payoutAllocationMethod,
        });
      }
      let assignments: Array<{ membershipId: string; position: number }>;
      if (joinOrder) {
        assignments = this.joinOrder(group, live, rules.maxMembers);
      } else {
        assignments = input.assignments ?? [];
        const liveIds = new Set(live.map((m) => m.id));
        const given = new Set(assignments.map((a) => a.membershipId));
        if (given.size !== assignments.length || assignments.some((a) => !liveIds.has(a.membershipId))) {
          throw new AppError('POSITION_CONFLICT', 'Unknown or repeated member');
        }
        if (given.size !== liveIds.size) {
          throw new AppError('POSITIONS_INCOMPLETE', undefined, {
            missing: live.filter((m) => !given.has(m.id)).map((m) => m.id),
          });
        }
        const positions = assignments.map((a) => a.position);
        if (
          new Set(positions).size !== positions.length ||
          positions.some((p) => !Number.isInteger(p) || p < 1 || p > rules.maxMembers)
        ) {
          throw new AppError('POSITION_CONFLICT', 'Positions must be unique and within 1..maxMembers');
        }
        const organizer = live.find((m) => m.role === 'ORGANIZER');
        const organizerPos = assignments.find((a) => a.membershipId === organizer?.id)?.position;
        if (
          group.visibility === 'PUBLIC' &&
          organizerPos !== undefined &&
          organizerPos <= 2 &&
          !this.config.get('EKUB_ORGANIZER_EARLY_POSITION_ALLOWED')
        ) {
          throw new AppError(
            'POSITION_CONFLICT',
            'The organizer cannot take position 1 or 2 in a public group',
            {
              reason: 'ORGANIZER_EARLY_POSITION',
            },
          );
        }
      }
      const before = new Map(
        (await tx.payoutPosition.findMany({ where: { groupId } })).map((p) => [p.membershipId, p.position]),
      );
      await tx.payoutPosition.deleteMany({ where: { groupId } });
      await tx.payoutPosition.createMany({
        data: assignments.map((a) => ({ groupId, ...a, method: rules.payoutAllocationMethod })),
      });
      // Only a member whose place moved must confirm again: a first order (no place before)
      // follows the rules they signed, and an unchanged place changes nothing they agreed to.
      const moved = assignments
        .filter((a) => before.has(a.membershipId) && before.get(a.membershipId) !== a.position)
        .map((a) => a.membershipId);
      await this.engine.resetConfirmations(tx, groupId, 'POSITIONS_CHANGED', actor, moved);
      await this.engine.afterMembershipChange(tx, groupId);
      await tx.ekubGroup.update({ where: { id: groupId }, data: { version: { increment: 1 } } });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.positions_assigned',
        resourceType: 'ekub_group',
        resourceId: groupId,
        groupId,
        outcome: 'SUCCESS',
        changes: { assignments },
        ...clientAudit(client),
      });
      return { positions: assignments.sort((a, b) => a.position - b.position) };
    });
  }

  private joinOrder(group: EkubGroup, live: Array<{ id: string; role: MembershipRole }>, max: number) {
    const organizerLast =
      group.visibility === 'PUBLIC' && !this.config.get('EKUB_ORGANIZER_EARLY_POSITION_ALLOWED');
    const ordered = organizerLast
      ? [...live.filter((m) => m.role !== 'ORGANIZER'), ...live.filter((m) => m.role === 'ORGANIZER')]
      : live;
    return ordered.map((m, i) => ({
      membershipId: m.id,
      position: organizerLast && m.role === 'ORGANIZER' ? max : i + 1,
    }));
  }

  private async resetPositions(tx: Tx, group: EkubGroup, rotation: boolean): Promise<void> {
    await tx.payoutPosition.deleteMany({ where: { groupId: group.id, lockedAt: null } });
    if (!rotation) return;
    const rules = await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: group.currentRuleVersionId! } });
    const live = await tx.membership.findMany({
      where: { groupId: group.id, status: { in: LIVE_MEMBERSHIP } },
      orderBy: { createdAt: 'asc' },
    });
    await tx.payoutPosition.createMany({
      data: this.joinOrder(group, live, rules.maxMembers).map((a) => ({
        groupId: group.id,
        ...a,
        method: rules.payoutAllocationMethod,
      })),
    });
  }

  private async reload(tx: Tx, groupId: string, membershipId: string) {
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    const rules = await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: group.currentRuleVersionId! } });
    const membership = await tx.membership.findUniqueOrThrow({ where: { id: membershipId } });
    return this.views.memberView(group, rules, membership, tx);
  }

  private async referenceCode(tx: Tx): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      let code = 'EKB-';
      for (let i = 0; i < 6; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
      if (!(await tx.ekubGroup.findUnique({ where: { referenceCode: code }, select: { id: true } })))
        return code;
    }
    throw new AppError('SERVICE_UNAVAILABLE', 'Could not allocate a reference code');
  }
}

export const isKnownPrismaError = (e: unknown, code: string) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === code;
