import { Injectable } from '@nestjs/common';
import { EkubGroup, EkubRuleVersion, Membership, RoundStatus } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { trustForUser } from '../../../common/domain/trust';
import { etagOf } from '../../../common/http/etag';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { effectiveGoal, goalProgress, goalView } from '../domain/goal';
import { chatUnread } from './chat.service';
import { payoutPerRound, rulesFromRow, rulesView } from '../domain/rules';
import { LIVE_MEMBERSHIP, PRE_ACTIVATION } from '../domain/state-machines';
import { displayNameOf } from './group-access';

const IN_PROGRESS_ROUND: RoundStatus[] = [
  'COLLECTING',
  'OVERDUE',
  'COLLECTION_COMPLETE',
  'PAYOUT_PENDING',
  'PAYOUT_IN_PROGRESS',
  'SUSPENDED',
];

type Db = Tx | PrismaService;

/**
 * What the caller may do next; clients render buttons from this, the API still re-checks.
 * `full`: every place is taken, so there is nobody left to invite. `placedByJoining`: the order
 * is the joining order and everyone already has their place, so there is no order to set.
 */
export function allowedActions(
  group: EkubGroup,
  m: Membership,
  ctx: { full?: boolean; placedByJoining?: boolean } = {},
): string[] {
  const a: string[] = [];
  if (!LIVE_MEMBERSHIP.includes(m.status)) return ['VIEW_ROUNDS'];
  const pre = PRE_ACTIVATION.includes(group.status);
  const running = group.status === 'ACTIVE' || group.status === 'SUSPENDED';
  const organizer = m.role === 'ORGANIZER';
  const manager = organizer || m.role === 'GROUP_ADMIN';
  a.push('VIEW_MEMBERS', 'VIEW_ANNOUNCEMENTS');
  if (running || group.status === 'COMPLETED') a.push('VIEW_ROUNDS');
  if (pre && m.status === 'PENDING_CONFIRMATION' && group.status !== 'PENDING_REVIEW') a.push('CONFIRM');
  if (pre && !organizer) a.push('EXIT');
  if (manager && group.status !== 'CANCELLED') a.push('EDIT_DETAILS', 'POST_ANNOUNCEMENT');
  // Goals are informational: any live member sets their own; the organizer sets the group's.
  if (pre || running) a.push('SET_MY_GOAL');
  if (organizer && (pre || running)) a.push('EDIT_GOAL');
  if (manager && (group.status === 'DRAFT' || group.status === 'RECRUITING') && !ctx.full) a.push('INVITE');
  if (
    manager &&
    group.visibility === 'PUBLIC' &&
    (group.status === 'RECRUITING' || group.status === 'READY')
  ) {
    a.push('REVIEW_APPLICATIONS');
  }
  if (manager && pre) a.push('REMOVE_MEMBER');
  if (organizer) {
    if (group.status === 'DRAFT' || group.status === 'RECRUITING' || group.status === 'READY')
      a.push('EDIT_RULES');
    if (group.status === 'DRAFT') a.push('SUBMIT');
    if (pre && !ctx.placedByJoining) a.push('ASSIGN_POSITIONS');
    if (pre) a.push('CHANGE_ROLES', 'CANCEL');
    if (group.status === 'READY') a.push('ACTIVATE');
    if (group.status === 'ACTIVE') a.push('PROPOSE_RULE_CHANGE');
  }
  return a;
}

/** Every live member of the group has a payout place. */
async function everyonePlaced(db: Db, groupId: string): Promise<boolean> {
  const unplaced = await db.membership.count({
    where: { groupId, status: { in: LIVE_MEMBERSHIP }, payoutPositions: { none: {} } },
  });
  return unplaced === 0;
}

/** What a member has saved in a group: their settled contributions. */
export async function savedBy(db: Db, membershipId: string): Promise<bigint> {
  const sum = await db.contributionObligation.aggregate({
    where: { membershipId, status: 'SETTLED' },
    _sum: { amountDue: true },
  });
  return sum._sum.amountDue ?? 0n;
}

@Injectable()
export class GroupViews {
  constructor(private readonly prisma: PrismaService) {}

  async memberView(group: EkubGroup, rules: EkubRuleVersion, m: Membership, db: Db = this.prisma) {
    const spec = rulesFromRow(rules);
    const [organizer, position, current, completed] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { id: group.organizerId }, include: { profile: true } }),
      db.payoutPosition.findUnique({
        where: { groupId_membershipId: { groupId: group.id, membershipId: m.id } },
      }),
      db.round.findFirst({
        where: { groupId: group.id, status: { in: IN_PROGRESS_ROUND } },
        orderBy: { roundNumber: 'asc' },
        select: { roundNumber: true },
      }),
      db.round.count({ where: { groupId: group.id, status: 'COMPLETED' } }),
    ]);
    const myGoal = effectiveGoal(m, group);
    const saved = myGoal ? await savedBy(db, m.id) : 0n;
    return {
      access: 'MEMBER' as const,
      id: group.id,
      referenceCode: group.referenceCode,
      name: group.name,
      description: group.description,
      visibility: group.visibility,
      status: group.status,
      operatingMode: group.operatingMode,
      verificationStatus: group.verificationStatus,
      organizer: {
        // Company-run Ekubs show the company, never the staff member who opened them.
        displayName: group.managedByPlatform ? 'Digital Ekub' : displayNameOf(organizer.profile),
        verified: kycAtLeast(organizer.kycLevel, 'L2_VERIFIED'),
        trust: await trustForUser(db, organizer.id),
      },
      rules: rulesView(spec, { version: rules.version, status: rules.status, hash: rules.agreementHash }),
      payoutPerRound: payoutPerRound(spec).toJSON(),
      memberCount: group.memberCount,
      myMembership: { id: m.id, role: m.role, status: m.status, position: position?.position ?? null },
      progress: { currentRound: current?.roundNumber ?? null, roundsCompleted: completed },
      goal: goalView(group, payoutPerRound(spec)),
      myGoalProgress: myGoal ? goalProgress(myGoal, saved) : null,
      chatUnread: await chatUnread(db, group.id, m.id),
      activatedAt: group.activatedAt,
      allowedActions: allowedActions(group, m, {
        full: group.memberCount >= spec.maxMembers,
        placedByJoining:
          spec.payoutAllocationMethod === 'PREDETERMINED_ROTATION' && (await everyonePlaced(db, group.id)),
      }),
      etag: etagOf(group.version),
    };
  }

  /** Limited view for a caller with a pending application or a direct invitation. */
  async previewView(group: EkubGroup, rules: EkubRuleVersion, db: Db = this.prisma) {
    const spec = rulesFromRow(rules);
    const organizer = await db.user.findUniqueOrThrow({
      where: { id: group.organizerId },
      include: { profile: true },
    });
    return {
      access: 'PREVIEW' as const,
      id: group.id,
      referenceCode: group.referenceCode,
      name: group.name,
      description: group.description,
      visibility: group.visibility,
      status: group.status,
      operatingMode: group.operatingMode,
      verificationStatus: group.verificationStatus,
      organizer: {
        // Company-run Ekubs show the company, never the staff member who opened them.
        displayName: group.managedByPlatform ? 'Digital Ekub' : displayNameOf(organizer.profile),
        verified: kycAtLeast(organizer.kycLevel, 'L2_VERIFIED'),
        trust: await trustForUser(db, organizer.id),
      },
      rules: rulesView(spec, { version: rules.version, status: rules.status, hash: rules.agreementHash }),
      payoutPerRound: payoutPerRound(spec).toJSON(),
      memberCount: group.memberCount,
      myMembership: null,
      progress: null,
      goal: goalView(group, payoutPerRound(spec)),
      myGoalProgress: null,
      activatedAt: group.activatedAt,
      allowedActions: [] as string[],
      etag: etagOf(group.version),
    };
  }
}

export type GroupView =
  Awaited<ReturnType<GroupViews['memberView']>> | Awaited<ReturnType<GroupViews['previewView']>>;
