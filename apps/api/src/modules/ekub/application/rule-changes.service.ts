import { Injectable } from '@nestjs/common';
import { ConsentDecision, ConsentRequirement, Prisma, RuleChangeProposal } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addDays, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { expectedPool, scheduleRulesOf } from '../domain/round-plan';
import {
  agreementHash,
  changedRuleFields,
  FINANCIAL_FIELDS,
  FROZEN_AFTER_ACTIVATION,
  mergeRules,
  RulesApiInput,
  rulesFromRow,
  RulesSpec,
  rulesToColumns,
  rulesView,
  validateRules,
} from '../domain/rules';
import { computeSchedule, RoundSchedule, scheduleViolation, utcToZonedDate } from '../domain/schedule';
import { EntitlementsService } from '../../users/application/entitlements.service';
import { GroupAccess, lockGroupRow } from './group-access';
import { ReceivingAccounts } from './receiving-accounts';
import { RulesPolicy } from './rules-policy';

/** Members who vote on a proposal: those bound by the running rules. */
const VOTING = ['ACTIVE', 'SUSPENDED'] as const;

export interface ProposeInput {
  changes: RulesApiInput;
  reason: string;
  consentRequirement?: ConsentRequirement;
}

@Injectable()
export class RuleChangesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly policy: RulesPolicy,
    private readonly entitlements: EntitlementsService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly receiving: ReceivingAccounts,
  ) {}

  async propose(principal: Principal, groupId: string, input: ProposeInput, client: ClientInfo) {
    try {
      return await this.prisma.inTransaction(async (tx) => {
        const { group, rules, membership } = await this.access.member(groupId, principal.userId, {
          roles: ['ORGANIZER'],
          statuses: [...VOTING],
          lock: tx,
        });
        if (group.status !== 'ACTIVE') throw new AppError('INVALID_GROUP_STATE');
        const open = await tx.ruleChangeProposal.findFirst({
          where: { groupId, status: 'OPEN' },
          select: { id: true },
        });
        if (open) throw new AppError('PROPOSAL_ALREADY_OPEN', undefined, { proposalId: open.id });

        const base = rulesFromRow(rules);
        const { payTo, ...changes } = input.changes;
        const resolved = await this.receiving.resolvePayTo(tx, group.organizerId, payTo);
        const next = mergeRules(base, { ...changes, ...(resolved !== undefined ? { payTo: resolved } : {}) });
        const fields = changedRuleFields(base, next);
        if (!fields.length) {
          throw new AppError('VALIDATION_FAILED', 'The proposal changes nothing', {}, [
            { field: 'changes', code: 'NO_CHANGES' },
          ]);
        }
        const frozen = fields.filter((f) => (FROZEN_AFTER_ACTIVATION as readonly string[]).includes(f));
        if (frozen.length) throw new AppError('RULE_CHANGE_NOT_ALLOWED', undefined, { fields: frozen });
        const financial = fields.some((f) => (FINANCIAL_FIELDS as readonly string[]).includes(f));
        const requirement = input.consentRequirement ?? 'UNANIMOUS';
        if (financial && requirement !== 'UNANIMOUS') {
          throw new AppError('VALIDATION_FAILED', 'Financial changes need unanimous consent', {}, [
            { field: 'consentRequirement', code: 'UNANIMOUS_REQUIRED' },
          ]);
        }
        const ent = await this.entitlements.of(group.organizerId, tx);
        validateRules(
          next,
          this.policy.context(
            group.operatingMode,
            ent.maxMembersPerGroup,
            false,
            undefined,
            ent.maxPotPerRound,
          ),
        );
        await this.futureSchedule(tx, groupId, next);

        const last = await tx.ekubRuleVersion.aggregate({ where: { groupId }, _max: { version: true } });
        const version = (last._max.version ?? 0) + 1;
        const proposed = await tx.ekubRuleVersion.create({
          data: {
            ...rulesToColumns(next),
            groupId,
            version,
            status: 'DRAFT',
            agreementHash: agreementHash(groupId, version, next),
            createdById: principal.userId,
          },
        });
        const proposal = await tx.ruleChangeProposal.create({
          data: {
            groupId,
            fromVersionId: rules.id,
            toVersionId: proposed.id,
            proposedById: principal.userId,
            reason: input.reason.trim(),
            consentRequirement: requirement,
            expiresAt: addDays(this.clock.now(), this.config.get('EKUB_RULE_CHANGE_TTL_DAYS')),
          },
        });
        // Proposing is the organizer's acceptance.
        await tx.ruleChangeConsent.create({
          data: { proposalId: proposal.id, membershipId: membership.id, decision: 'ACCEPT' },
        });
        await this.outbox.add(tx, {
          aggregateType: 'group',
          aggregateId: groupId,
          eventType: 'group.rule_change_proposed',
          payload: { proposalId: proposal.id, fields },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'ekub.rule_change_proposed',
          resourceType: 'rule_change_proposal',
          resourceId: proposal.id,
          groupId,
          outcome: 'SUCCESS',
          reason: input.reason,
          changes: { fields, consentRequirement: requirement, toVersion: version },
          ...clientAudit(client),
        });
        await this.settle(tx, proposal);
        return this.view(tx, proposal.id, membership.id);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new AppError('PROPOSAL_ALREADY_OPEN');
      throw e;
    }
  }

  async consent(
    principal: Principal,
    proposalId: string,
    input: { decision: ConsentDecision; agreementHash: string },
    client: ClientInfo,
  ) {
    const found = await this.prisma.ruleChangeProposal.findUnique({ where: { id: proposalId } });
    if (!found) throw new AppError('NOT_FOUND');
    try {
      return await this.prisma.inTransaction(async (tx) => {
        const { membership } = await this.access.member(found.groupId, principal.userId, {
          statuses: [...VOTING],
          lock: tx,
        });
        const proposal = await tx.ruleChangeProposal.findUniqueOrThrow({
          where: { id: proposalId },
          include: { toVersion: true },
        });
        if (proposal.status !== 'OPEN' || proposal.expiresAt <= this.clock.now())
          throw new AppError('PROPOSAL_CLOSED');
        if (input.agreementHash !== proposal.toVersion.agreementHash) {
          throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, {
            currentHash: proposal.toVersion.agreementHash,
          });
        }
        const prior = await tx.ruleChangeConsent.findUnique({
          where: { proposalId_membershipId: { proposalId, membershipId: membership.id } },
        });
        if (prior) throw new AppError('ALREADY_DECIDED');
        await tx.ruleChangeConsent.create({
          data: { proposalId, membershipId: membership.id, decision: input.decision },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'ekub.rule_change_consent',
          resourceType: 'rule_change_proposal',
          resourceId: proposalId,
          groupId: proposal.groupId,
          outcome: 'SUCCESS',
          changes: { decision: input.decision },
          ...clientAudit(client),
        });
        await this.settle(tx, proposal);
        return this.view(tx, proposalId, membership.id);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new AppError('ALREADY_DECIDED');
      throw e;
    }
  }

  async get(principal: Principal, proposalId: string) {
    const p = await this.prisma.ruleChangeProposal.findUnique({ where: { id: proposalId } });
    if (!p) throw new AppError('NOT_FOUND');
    const { membership } = await this.access.member(p.groupId, principal.userId);
    return this.view(this.prisma, proposalId, membership.id);
  }

  async list(principal: Principal, groupId: string) {
    const { membership } = await this.access.member(groupId, principal.userId);
    const rows = await this.prisma.ruleChangeProposal.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true },
    });
    return Promise.all(rows.map((r) => this.view(this.prisma, r.id, membership.id)));
  }

  /** Tick: OPEN proposals past their expiry become EXPIRED; the proposed version is rejected. */
  async expireDue(): Promise<number> {
    const due = await this.prisma.ruleChangeProposal.findMany({
      where: { status: 'OPEN', expiresAt: { lte: this.clock.now() } },
      select: { id: true, groupId: true },
      take: 200,
    });
    for (const p of due) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, p.groupId);
        const fresh = await tx.ruleChangeProposal.findUniqueOrThrow({ where: { id: p.id } });
        if (fresh.status === 'OPEN') await this.close(tx, fresh, 'EXPIRED');
      });
    }
    return due.length;
  }

  /** Decides the proposal as soon as the outcome is certain. */
  private async settle(tx: Tx, proposal: RuleChangeProposal): Promise<void> {
    const voters = await tx.membership.findMany({
      where: { groupId: proposal.groupId, status: { in: [...VOTING] } },
      select: { id: true },
    });
    const ids = new Set(voters.map((v) => v.id));
    const votes = (await tx.ruleChangeConsent.findMany({ where: { proposalId: proposal.id } })).filter((c) =>
      ids.has(c.membershipId),
    );
    const accepts = votes.filter((v) => v.decision === 'ACCEPT').length;
    const rejects = votes.length - accepts;
    const n = ids.size;
    // UNANIMOUS: every voter accepts. SUPERMAJORITY: at least two thirds accept.
    const needed = proposal.consentRequirement === 'UNANIMOUS' ? n : Math.ceil((2 * n) / 3);
    if (accepts >= needed) await this.apply(tx, proposal);
    else if (n - rejects < needed) await this.close(tx, proposal, 'REJECTED');
  }

  private async close(tx: Tx, proposal: RuleChangeProposal, status: 'REJECTED' | 'EXPIRED'): Promise<void> {
    await tx.ruleChangeProposal.update({
      where: { id: proposal.id },
      data: { status, decidedAt: this.clock.now() },
    });
    await tx.ekubRuleVersion.update({ where: { id: proposal.toVersionId }, data: { status: 'REJECTED' } });
    await this.outbox.add(tx, {
      aggregateType: 'group',
      aggregateId: proposal.groupId,
      eventType: `group.rule_change_${status.toLowerCase()}`,
      payload: { proposalId: proposal.id },
    });
    await this.audit.record(tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: `ekub.rule_change_${status.toLowerCase()}`,
      resourceType: 'rule_change_proposal',
      resourceId: proposal.id,
      groupId: proposal.groupId,
      outcome: 'SUCCESS',
    });
  }

  /** New version becomes ACTIVE; only rounds that have not started are regenerated. */
  private async apply(tx: Tx, proposal: RuleChangeProposal): Promise<void> {
    const now = this.clock.now();
    const next = rulesFromRow(
      await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: proposal.toVersionId } }),
    );
    const plan = await this.futureSchedule(tx, proposal.groupId, next);

    await tx.ekubRuleVersion.update({
      where: { id: proposal.fromVersionId },
      data: { status: 'SUPERSEDED' },
    });
    const activated = await tx.ekubRuleVersion.update({
      where: { id: proposal.toVersionId },
      data: { status: 'ACTIVE', activatedAt: now },
    });
    await tx.ekubGroup.update({
      where: { id: proposal.groupId },
      data: { currentRuleVersionId: activated.id, version: { increment: 1 } },
    });
    const pool = expectedPool(next);
    for (const s of plan) {
      const round = await tx.round.update({
        where: { groupId_roundNumber: { groupId: proposal.groupId, roundNumber: s.roundNumber } },
        data: {
          ruleVersionId: activated.id,
          startsAt: s.startsAt,
          contributionDeadline: s.contributionDeadline,
          graceEndsAt: s.graceEndsAt,
          scheduledPayoutAt: s.scheduledPayoutAt,
          expectedPoolAmount: pool,
          version: { increment: 1 },
        },
      });
      for (const p of s.installments) {
        await tx.contributionObligation.updateMany({
          where: { roundId: round.id, installmentNumber: p.number, status: 'SCHEDULED' },
          data: {
            amountDue: next.contributionAmount,
            dueAt: p.deadline,
            graceEndsAt: p.graceEndsAt,
            opensAt: p.number === 1 ? null : p.startsAt,
          },
        });
      }
    }
    // Members who accepted are now bound by the new agreement text.
    const accepted = await tx.ruleChangeConsent.findMany({
      where: { proposalId: proposal.id, decision: 'ACCEPT' },
      select: { membershipId: true },
    });
    await tx.membership.updateMany({
      where: { id: { in: accepted.map((a) => a.membershipId) } },
      data: { agreedRuleVersionId: activated.id, agreementHash: activated.agreementHash, agreedAt: now },
    });
    await tx.ruleChangeProposal.update({
      where: { id: proposal.id },
      data: { status: 'APPROVED', decidedAt: now },
    });
    await this.outbox.add(tx, {
      aggregateType: 'group',
      aggregateId: proposal.groupId,
      eventType: 'group.rule_change_applied',
      payload: { proposalId: proposal.id, version: activated.version, roundsRescheduled: plan.length },
    });
    await this.audit.record(tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: 'ekub.rule_change_applied',
      resourceType: 'rule_change_proposal',
      resourceId: proposal.id,
      groupId: proposal.groupId,
      outcome: 'SUCCESS',
      changes: { version: activated.version, roundsRescheduled: plan.length },
    });
  }

  /**
   * Recomputes the not-yet-started rounds under the proposed rules, anchored on the next
   * round's existing start date, and checks the joined schedule (started + future) is valid.
   */
  private async futureSchedule(tx: Tx, groupId: string, spec: RulesSpec): Promise<RoundSchedule[]> {
    const rounds = await tx.round.findMany({ where: { groupId }, orderBy: { roundNumber: 'asc' } });
    const firstScheduled = rounds.find((r) => r.status === 'SCHEDULED');
    if (!firstScheduled) throw new AppError('RULE_CHANGE_NOT_ALLOWED', 'No future rounds remain to change');
    const anchor = {
      roundNumber: firstScheduled.roundNumber,
      date: utcToZonedDate(firstScheduled.startsAt, spec.timezone),
    };
    const future = computeSchedule(scheduleRulesOf(spec), firstScheduled.roundNumber, anchor);
    const started: RoundSchedule[] = rounds
      .filter((r) => r.roundNumber < firstScheduled.roundNumber)
      .map((r) => ({
        roundNumber: r.roundNumber,
        roundStartDate: utcToZonedDate(r.startsAt, spec.timezone),
        startsAt: r.startsAt,
        contributionDeadline: r.contributionDeadline,
        graceEndsAt: r.graceEndsAt,
        scheduledPayoutAt: r.scheduledPayoutAt,
        // Started rounds keep their dates; only the span (start to last deadline) is checked.
        installments: [
          { number: 1, startsAt: r.startsAt, deadline: r.contributionDeadline, graceEndsAt: r.graceEndsAt },
        ],
      }));
    const violation = scheduleViolation([...started, ...future]);
    if (violation)
      throw new AppError('SCHEDULE_INVALID', undefined, { round: violation.round, reason: violation.code });
    return future;
  }

  private async view(db: Tx | PrismaService, proposalId: string, myMembershipId: string) {
    const p = await db.ruleChangeProposal.findUniqueOrThrow({
      where: { id: proposalId },
      include: { fromVersion: true, toVersion: true, consents: true },
    });
    const from = rulesFromRow(p.fromVersion);
    const to = rulesFromRow(p.toVersion);
    const voters = await db.membership.count({ where: { groupId: p.groupId, status: { in: [...VOTING] } } });
    const mine = p.consents.find((c) => c.membershipId === myMembershipId);
    return {
      id: p.id,
      groupId: p.groupId,
      status: p.status,
      reason: p.reason,
      consentRequirement: p.consentRequirement,
      changedFields: changedRuleFields(from, to),
      proposedRules: rulesView(to, {
        version: p.toVersion.version,
        status: p.toVersion.status,
        hash: p.toVersion.agreementHash,
      }),
      tally: {
        eligible: voters,
        accepted: p.consents.filter((c) => c.decision === 'ACCEPT').length,
        rejected: p.consents.filter((c) => c.decision === 'REJECT').length,
      },
      myDecision: mine?.decision ?? null,
      expiresAt: p.expiresAt,
      decidedAt: p.decidedAt,
      createdAt: p.createdAt,
    };
  }
}
