import { Injectable } from '@nestjs/common';
import { GroupStatus, GroupVerificationStatus, GroupVisibility } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { AuditService } from '../../audit/audit.service';
import { goalView } from '../domain/goal';
import { payoutPerRound, rulesFromRow, rulesView } from '../domain/rules';
import { displayNameOf, lockGroupRow } from './group-access';
import { MembershipEngine } from './membership-engine';
import { RoundsService } from './rounds.service';

export interface AdminGroupQuery {
  status?: GroupStatus;
  visibility?: GroupVisibility;
  verificationStatus?: GroupVerificationStatus;
  /** Only company-run Ekubs (true) or only organizer-run ones (false). */
  managed?: boolean;
  q?: string;
  limit: number;
  cursor?: string;
}

/** Staff group operations (docs/05 §15). Every action is audited with the staff actor. */
@Injectable()
export class AdminGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: MembershipEngine,
    private readonly rounds: RoundsService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async list(q: AdminGroupQuery) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.ekubGroup.findMany({
      where: {
        ...(q.status && { status: q.status }),
        ...(q.visibility && { visibility: q.visibility }),
        ...(q.verificationStatus && { verificationStatus: q.verificationStatus }),
        ...(q.managed !== undefined && { managedByPlatform: q.managed }),
        ...(q.q && {
          OR: [
            { referenceCode: q.q.toUpperCase() },
            { name: { contains: q.q, mode: 'insensitive' as const } },
          ],
        }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
      include: { currentRuleVersion: true },
    });
    return toPage(
      rows,
      q.limit,
      (g) => ({
        id: g.id,
        referenceCode: g.referenceCode,
        name: g.name,
        visibility: g.visibility,
        status: g.status,
        operatingMode: g.operatingMode,
        verificationStatus: g.verificationStatus,
        managedByPlatform: g.managedByPlatform,
        memberCount: g.memberCount,
        maxMembers: g.currentRuleVersion?.maxMembers ?? null,
        contribution: g.currentRuleVersion
          ? Money.ofSantim(g.currentRuleVersion.contributionAmount).toJSON()
          : null,
        createdAt: g.createdAt,
      }),
      (g) => ({ id: g.id }),
    );
  }

  async detail(staffId: string, groupId: string, client: ClientInfo) {
    const group = await this.prisma.ekubGroup.findUnique({
      where: { id: groupId },
      include: { currentRuleVersion: true },
    });
    if (!group) throw new AppError('NOT_FOUND');
    const members = await this.prisma.membership.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { id: true, phoneE164: true, kycLevel: true, status: true, profile: true } },
        payoutPositions: true,
      },
    });
    const signatures = await this.prisma.agreementSignature.findMany({
      where: { groupId },
      orderBy: { signedAt: 'asc' },
      select: { id: true, signerName: true, signedAt: true, idDocumentType: true, idNumberMasked: true },
    });
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'admin.group_viewed',
      resourceType: 'ekub_group',
      resourceId: groupId,
      groupId,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
    const rules = group.currentRuleVersion!;
    const spec = rulesFromRow(rules);
    return {
      id: group.id,
      referenceCode: group.referenceCode,
      name: group.name,
      description: group.description,
      visibility: group.visibility,
      status: group.status,
      statusReason: group.statusReason,
      operatingMode: group.operatingMode,
      verificationStatus: group.verificationStatus,
      managedByPlatform: group.managedByPlatform,
      organizerId: group.organizerId,
      memberCount: group.memberCount,
      goal: goalView(group, payoutPerRound(spec)),
      rules: rulesView(spec, {
        version: rules.version,
        status: rules.status,
        hash: rules.agreementHash,
      }),
      members: members.map((m) => ({
        membershipId: m.id,
        userId: m.userId,
        displayName: displayNameOf(m.user.profile),
        phoneMasked: m.user.phoneE164 ? maskPhone(m.user.phoneE164) : null,
        kycLevel: m.user.kycLevel,
        userStatus: m.user.status,
        role: m.role,
        status: m.status,
        position: m.payoutPositions[0]?.position ?? null,
        joinedAt: m.createdAt,
      })),
      signatures,
      activatedAt: group.activatedAt,
      createdAt: group.createdAt,
    };
  }

  /** PENDING_REVIEW → RECRUITING and listed publicly. */
  async verify(
    staffId: string,
    groupId: string,
    note: string | undefined,
    client: ClientInfo,
  ): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const group = await this.lock(tx, groupId);
      if (group.status !== 'PENDING_REVIEW') throw new AppError('INVALID_GROUP_STATE');
      await this.engine.setStatus(tx, group, 'RECRUITING');
      await tx.ekubGroup.update({ where: { id: groupId }, data: { verificationStatus: 'VERIFIED' } });
      await this.engine.afterMembershipChange(tx, groupId);
      await this.record(tx, staffId, 'admin.group_verified', groupId, note, client);
    });
  }

  /** Under review: back to DRAFT for changes. Verified: delisted (REVOKED). */
  async revokeVerification(
    staffId: string,
    groupId: string,
    reason: string,
    client: ClientInfo,
  ): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const group = await this.lock(tx, groupId);
      if (group.status === 'PENDING_REVIEW') {
        await this.engine.setStatus(tx, group, 'DRAFT', reason);
        await tx.ekubGroup.update({ where: { id: groupId }, data: { verificationStatus: 'UNVERIFIED' } });
      } else if (group.verificationStatus === 'VERIFIED') {
        await tx.ekubGroup.update({
          where: { id: groupId },
          data: { verificationStatus: 'REVOKED', statusReason: reason, version: { increment: 1 } },
        });
        await this.outbox.add(tx, {
          aggregateType: 'group',
          aggregateId: groupId,
          eventType: 'group.verification_revoked',
          payload: { reason },
        });
      } else {
        throw new AppError('INVALID_GROUP_STATE');
      }
      await this.record(tx, staffId, 'admin.group_verification_revoked', groupId, reason, client);
    });
  }

  async suspend(staffId: string, groupId: string, reason: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const group = await this.lock(tx, groupId);
      if (group.status !== 'ACTIVE') throw new AppError('INVALID_GROUP_STATE');
      await this.engine.setStatus(tx, group, 'SUSPENDED', reason);
      await this.record(tx, staffId, 'admin.group_suspended', groupId, reason, client);
    });
  }

  async resume(staffId: string, groupId: string, reason: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const group = await this.lock(tx, groupId);
      if (group.status !== 'SUSPENDED') throw new AppError('INVALID_GROUP_STATE');
      await this.engine.setStatus(tx, group, 'ACTIVE', reason);
      await this.record(tx, staffId, 'admin.group_resumed', groupId, reason, client);
    });
  }

  async suspendRound(staffId: string, roundId: string, reason: string, client: ClientInfo): Promise<void> {
    const r = await this.findRound(roundId);
    await this.prisma.inTransaction(async (tx) => {
      await lockGroupRow(tx, r.groupId);
      const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
      if (!['COLLECTING', 'OVERDUE', 'PAYOUT_PENDING'].includes(round.status))
        throw new AppError('INVALID_GROUP_STATE');
      await this.rounds.roundTo(tx, round, 'SUSPENDED', { statusReason: reason });
      await this.record(tx, staffId, 'admin.round_suspended', round.groupId, reason, client, roundId);
    });
  }

  /** Resumes where the round left off: payout if collection had completed, else collection. */
  async resumeRound(staffId: string, roundId: string, reason: string, client: ClientInfo): Promise<void> {
    const r = await this.findRound(roundId);
    await this.prisma.inTransaction(async (tx) => {
      await lockGroupRow(tx, r.groupId);
      const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
      if (round.status !== 'SUSPENDED') throw new AppError('INVALID_GROUP_STATE');
      await this.rounds.roundTo(tx, round, round.collectionCompletedAt ? 'PAYOUT_PENDING' : 'COLLECTING', {
        statusReason: reason,
      });
      await this.record(tx, staffId, 'admin.round_resumed', round.groupId, reason, client, roundId);
    });
  }

  private async findRound(id: string) {
    const r = await this.prisma.round.findUnique({ where: { id }, select: { groupId: true } });
    if (!r) throw new AppError('NOT_FOUND');
    return r;
  }

  private async lock(tx: Tx, groupId: string) {
    await lockGroupRow(tx, groupId);
    return tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
  }

  private record(
    tx: Tx,
    staffId: string,
    action: string,
    groupId: string,
    reason: string | undefined,
    client: ClientInfo,
    roundId?: string,
  ) {
    return this.audit.record(tx, {
      actorType: 'STAFF',
      actorId: staffId,
      action,
      resourceType: roundId ? 'round' : 'ekub_group',
      resourceId: roundId ?? groupId,
      groupId,
      outcome: 'SUCCESS',
      reason: reason ?? null,
      ...clientAudit(client),
    });
  }
}
