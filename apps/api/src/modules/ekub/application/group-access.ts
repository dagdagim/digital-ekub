import { Injectable } from '@nestjs/common';
import {
  EkubGroup,
  EkubRuleVersion,
  Membership,
  MembershipRole,
  MembershipStatus,
  Prisma,
} from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';

/** Memberships that may read a group: live members plus those who completed it. */
export const VISIBLE_MEMBERSHIP: MembershipStatus[] = [...LIVE_MEMBERSHIP, 'COMPLETED'];

export interface MemberContext {
  group: EkubGroup;
  rules: EkubRuleVersion;
  membership: Membership;
}

type Db = Tx | PrismaService;

/**
 * Resource-level authorisation for group routes (docs/11 §3). A caller without a membership
 * gets 404 — never 403 — so group ids cannot be probed (IDOR, SEC-07). A member whose group
 * role is insufficient gets 403.
 */
@Injectable()
export class GroupAccess {
  constructor(private readonly prisma: PrismaService) {}

  async member(
    groupId: string,
    userId: string,
    opts: { roles?: MembershipRole[]; statuses?: MembershipStatus[]; lock?: Tx } = {},
  ): Promise<MemberContext> {
    const db: Db = opts.lock ?? this.prisma;
    if (opts.lock) await lockGroupRow(opts.lock, groupId);
    const membership = await db.membership.findFirst({
      where: { groupId, userId, status: { in: opts.statuses ?? VISIBLE_MEMBERSHIP } },
      orderBy: { createdAt: 'desc' },
    });
    if (!membership) throw new AppError('NOT_FOUND');
    if (opts.roles && !opts.roles.includes(membership.role)) throw new AppError('FORBIDDEN');
    const group = await db.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    const rules = await db.ekubRuleVersion.findUniqueOrThrow({ where: { id: group.currentRuleVersionId! } });
    return { group, rules, membership };
  }
}

/** Serialises every membership/capacity change of one group (docs/03 §6). */
export async function lockGroupRow(tx: Tx, groupId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT id FROM ekub_groups WHERE id = ${groupId}::uuid FOR UPDATE`,
  );
  if (!rows.length) throw new AppError('NOT_FOUND');
}

export function displayNameOf(
  profile: { displayName: string | null; givenName: string; fatherName: string } | null | undefined,
): string {
  if (!profile) return 'Member';
  if (profile.displayName) return profile.displayName;
  return `${profile.givenName} ${profile.fatherName.charAt(0)}.`;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
