import { Injectable } from '@nestjs/common';
import type { ContributionStatus, Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import type { PayTo } from '../../../common/domain/pay-to';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { displayNameOf, GroupAccess } from '../../ekub/application/group-access';
import { ReceivingAccounts } from '../../ekub/application/receiving-accounts';
import { paymentState } from '../../ekub/domain/payment-state';
import { FilesService } from '../../files/application/files.service';

type Profile = Parameters<typeof displayNameOf>[0];

/** Where a member's payment stands, for the record: the words every client shows. */
export type RecordStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'REVERSED';

const RECORD_STATUS: Record<ContributionStatus, RecordStatus> = {
  PENDING_ATTESTATION: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
  REVERSED: 'REVERSED',
};
const FROM_RECORD_STATUS: Record<RecordStatus, ContributionStatus> = {
  PENDING: 'PENDING_ATTESTATION',
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
  REVERSED: 'REVERSED',
};

/** A pot payout's stage, in the record's words. */
export type PotStatus = 'WAITING' | 'SENT' | 'CONFIRMED' | 'REJECTED' | 'FAILED';

const CONTRIBUTION_INCLUDE = {
  payer: { select: { profile: true, phoneE164: true } },
  obligation: {
    select: {
      id: true,
      groupId: true,
      membershipId: true,
      installmentNumber: true,
      group: { select: { id: true, name: true } },
      round: { select: { id: true, roundNumber: true, ruleVersionId: true, recipientMembershipId: true } },
    },
  },
  attestations: {
    orderBy: { createdAt: 'desc' },
    include: { attester: { select: { profile: true } } },
  },
} satisfies Prisma.ContributionInclude;
type ContributionRow = Prisma.ContributionGetPayload<{ include: typeof CONTRIBUTION_INCLUDE }>;

const PAYOUT_INCLUDE = {
  group: { select: { id: true, name: true } },
  round: { select: { id: true, roundNumber: true } },
  recipient: { select: { id: true, userId: true, user: { select: { profile: true } } } },
  payouts: { orderBy: { attemptNumber: 'desc' } },
} satisfies Prisma.PayoutRequestInclude;
type PayoutRow = Prisma.PayoutRequestGetPayload<{ include: typeof PAYOUT_INCLUDE }>;

/** Who said the money arrived: a person (staff shown as "Digital Ekub staff" to customers). */
function confirmedBy(c: ContributionRow, forStaff: boolean): { role: string; displayName: string | null } | null {
  if (c.status !== 'CONFIRMED' && c.status !== 'REJECTED' && c.status !== 'REVERSED') return null;
  if (c.evidenceClass !== 'MUTUAL_ATTESTATION') return { role: 'PROVIDER', displayName: null };
  const decisive = c.attestations.find((a) => (c.status === 'REJECTED' ? a.decision === 'DENY' : a.decision === 'CONFIRM'));
  if (!decisive) return null;
  if (decisive.role === 'PLATFORM') {
    return { role: 'PLATFORM', displayName: forStaff ? displayNameOf(decisive.attester.profile) : null };
  }
  // The collector's own share: nobody else was asked.
  if (decisive.role === 'PAYER') return { role: 'OWN_SHARE', displayName: displayNameOf(decisive.attester.profile) };
  return { role: decisive.role, displayName: displayNameOf(decisive.attester.profile) };
}

function potStatus(p: PayoutRow): PotStatus {
  const last = p.payouts[0];
  if (p.status === 'REJECTED' || p.status === 'CANCELLED') return 'REJECTED';
  if (p.status === 'COMPLETED' || last?.status === 'CONFIRMED') return 'CONFIRMED';
  if (last?.status === 'FAILED' || last?.status === 'REVERSED' || p.status === 'FAILED') return 'FAILED';
  if (last && (last.status === 'SUBMITTED' || last.status === 'AWAITING_RECIPIENT_CONFIRMATION')) return 'SENT';
  return 'WAITING';
}

/**
 * The money record of an Ekub: every member payment (to the organizer, to Digital Ekub's account,
 * or straight to the round's receiver) and, apart, every pot handed over. Members see who paid,
 * how much, when and whether it was confirmed; the one who collects the money (and the payer,
 * for their own) also sees the transaction ID, the account and the screenshot. Staff see all,
 * across Ekubs, with filters.
 */
@Injectable()
export class MoneyRecordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccess,
    private readonly receiving: ReceivingAccounts,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  // ---------------------------------------------------------------- members and the organizer

  async forGroup(principal: Principal, groupId: string) {
    const { group, rules, membership } = await this.access.member(groupId, principal.userId);
    const organizer = membership.role === 'ORGANIZER' || membership.role === 'GROUP_ADMIN';
    const rows = await this.prisma.contribution.findMany({
      where: { obligation: { groupId } },
      include: CONTRIBUTION_INCLUDE,
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
      take: 2000,
    });
    const rounds = await this.prisma.round.findMany({
      where: { groupId },
      orderBy: { roundNumber: 'asc' },
      include: { recipient: { include: { user: { select: { profile: true } } } } },
    });
    const collector = rules.contributionCollector;
    // The one who holds the money sees the details of every payment; anyone sees their own.
    const seesDetails = (c: ContributionRow) => {
      if (c.payerUserId === principal.userId) return true;
      if (collector === 'ORGANIZER') return organizer;
      if (collector === 'RECIPIENT_DIRECT') {
        const recipient = rounds.find((r) => r.id === c.obligation.round.id)?.recipient;
        return recipient?.userId === principal.userId || organizer;
      }
      return false;
    };
    const sentToCache = new Map<string, Awaited<ReturnType<ReceivingAccounts['maskedFor']>>>();
    const sentTo = async (c: ContributionRow) => {
      const round = rounds.find((r) => r.id === c.obligation.round.id);
      const key = round?.id ?? '';
      if (!sentToCache.has(key)) {
        const rv = await this.prisma.ekubRuleVersion.findUniqueOrThrow({
          where: { id: c.obligation.round.ruleVersionId },
          select: { payTo: true, contributionCollector: true },
        });
        sentToCache.set(
          key,
          await this.receiving.maskedFor(rv.contributionCollector, (rv.payTo ?? null) as PayTo | null, {
            organizerId: group.organizerId,
            recipientUserId: round?.recipient?.userId ?? null,
          }),
        );
      }
      return sentToCache.get(key) ?? null;
    };

    const payments = [];
    for (const c of rows) {
      const details = seesDetails(c);
      payments.push({
        id: c.id,
        roundNumber: c.obligation.round.roundNumber,
        installmentNumber: c.obligation.installmentNumber,
        payer: { membershipId: c.obligation.membershipId, displayName: displayNameOf(c.payer.profile) },
        amount: Money.ofSantim(c.amount).toJSON(),
        paidAt: c.paidAt,
        recordedAt: c.createdAt,
        method: c.paymentTransactionId ? 'IN_APP' : c.offPlatformMethod,
        providerCode: c.providerCode,
        externalReference: details ? c.externalReference : null,
        hasEvidence: Boolean(c.evidenceFileId),
        canOpenEvidence: details && Boolean(c.evidenceFileId),
        sentTo: details && c.evidenceClass === 'MUTUAL_ATTESTATION' ? await sentTo(c) : null,
        status: RECORD_STATUS[c.status],
        confirmedBy: confirmedBy(c, false),
        confirmedAt: c.confirmedAt,
        rejectionReason: details ? c.rejectionReason : null,
      });
    }

    const requests = await this.prisma.payoutRequest.findMany({
      where: { groupId },
      include: PAYOUT_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    const payouts = requests.map((p) => this.potLine(p, principal.userId, organizer));
    // Winner-direct: there is no hand-over, the members paid the receiver themselves.
    if (collector === 'RECIPIENT_DIRECT') {
      for (const r of rounds) {
        if (!['COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS', 'COMPLETED'].includes(r.status)) continue;
        const confirmed = rows
          .filter((c) => c.obligation.round.id === r.id && c.status === 'CONFIRMED')
          .reduce((sum, c) => sum + c.amount, 0n);
        payouts.push({
          id: `direct-${r.id}`,
          roundNumber: r.roundNumber,
          kind: 'DIRECT' as const,
          receiver: r.recipient ? displayNameOf(r.recipient.user.profile) : null,
          amount: Money.ofSantim(confirmed).toJSON(),
          status: 'CONFIRMED' as const,
          requestedAt: r.collectionCompletedAt ?? r.completedAt ?? r.updatedAt,
          sentAt: r.collectionCompletedAt,
          providerCode: null,
          externalReference: null,
          hasEvidence: false,
          canOpenEvidence: false,
          receiverConfirmedAt: r.collectionCompletedAt,
          sentBy: null,
        });
      }
    }
    payouts.sort((a, b) => b.roundNumber - a.roundNumber);

    return {
      group: {
        id: group.id,
        name: group.name,
        operatingMode: group.operatingMode,
        collector,
        frequency: rules.frequency,
        paymentsPerRound: rules.paymentsPerRound,
      },
      isOrganizer: organizer,
      payments,
      payouts,
    };
  }

  private potLine(p: PayoutRow, viewerId: string | null, organizer: boolean) {
    const last = p.payouts[0];
    const details = viewerId === null || organizer || p.recipient.userId === viewerId;
    return {
      id: p.id,
      roundNumber: p.round.roundNumber,
      kind: 'HANDOVER' as 'HANDOVER' | 'DIRECT',
      receiver: displayNameOf(p.recipient.user.profile) as string | null,
      amount: Money.ofSantim(last?.amount ?? p.amount).toJSON(),
      status: potStatus(p) as PotStatus,
      requestedAt: p.createdAt,
      sentAt: (last?.submittedAt ?? null) as Date | null,
      providerCode: (last?.providerCode ?? null) as string | null,
      externalReference: details ? (last?.externalReference ?? null) : null,
      hasEvidence: Boolean(last?.evidenceFileId),
      canOpenEvidence: details && Boolean(last?.evidenceFileId),
      receiverConfirmedAt: (last?.recipientConfirmedAt ?? last?.confirmedAt ?? null) as Date | null,
      sentBy: null as string | null,
    };
  }

  /** The grid the organizer keeps: a row per member, a box per round, for the Ekub's whole life. */
  async sheet(principal: Principal, groupId: string) {
    const { group, rules } = await this.access.member(groupId, principal.userId, {
      roles: ['ORGANIZER', 'GROUP_ADMIN'],
    });
    const now = this.clock.now();
    const rounds = await this.prisma.round.findMany({
      where: { groupId, status: { not: 'CANCELLED' } },
      orderBy: { roundNumber: 'asc' },
      include: { recipient: { include: { user: { select: { profile: true } } } } },
    });
    const positions = await this.prisma.payoutPosition.findMany({ where: { groupId } });
    const placeOf = (id: string) => positions.find((x) => x.membershipId === id)?.position ?? null;
    const memberships = (
      await this.prisma.membership.findMany({
        where: {
          groupId,
          OR: [
            { status: { in: ['ACTIVE', 'SUSPENDED', 'COMPLETED'] } },
            { obligations: { some: {} } },
          ],
        },
        include: { user: { select: { profile: true } } },
        orderBy: { createdAt: 'asc' },
      })
    ).sort((a, b) => (placeOf(a.id) ?? 1e9) - (placeOf(b.id) ?? 1e9));
    const obligations = await this.prisma.contributionObligation.findMany({
      where: { groupId },
      include: {
        contributions: {
          orderBy: { createdAt: 'desc' },
          include: { attestations: { orderBy: { createdAt: 'desc' }, include: { attester: { select: { profile: true } } } } },
        },
      },
    });
    const current = rounds.find((r) => !['SCHEDULED', 'COMPLETED'].includes(r.status)) ?? null;
    const cells = obligations.map((o) => {
      const round = rounds.find((r) => r.id === o.roundId);
      const c = o.contributions.find((x) => x.status !== 'REJECTED') ?? o.contributions[0] ?? null;
      let state: string = paymentState(o.status) ?? 'EXCUSED';
      if (state !== 'PAID' && c?.status === 'REJECTED') state = 'REJECTED';
      if (state === 'DUE' && o.graceEndsAt < now) state = 'LATE';
      const by = c ? confirmedBy({ ...c, payer: null, obligation: null } as unknown as ContributionRow, false) : null;
      return {
        roundNumber: round?.roundNumber ?? 0,
        installmentNumber: o.installmentNumber,
        membershipId: o.membershipId,
        obligationId: o.id,
        state,
        dueAt: o.dueAt,
        amountDue: Money.ofSantim(o.amountDue + o.lateFeeDue).toJSON(),
        amount: c ? Money.ofSantim(c.amount).toJSON() : null,
        paidAt: c?.paidAt ?? null,
        externalReference: c?.externalReference ?? null,
        contributionId: c?.id ?? null,
        hasEvidence: Boolean(c?.evidenceFileId),
        confirmedBy: by,
        confirmedAt: c?.confirmedAt ?? null,
        rejectionReason: c?.status === 'REJECTED' ? c.rejectionReason : null,
      };
    });
    return {
      group: {
        id: group.id,
        name: group.name,
        collector: rules.contributionCollector,
        frequency: rules.frequency,
        paymentsPerRound: rules.paymentsPerRound,
      },
      currentRound: current?.roundNumber ?? null,
      rounds: rounds.map((r) => {
        const mine = obligations.filter((o) => o.roundId === r.id);
        const expected = mine.reduce((s, o) => s + o.amountDue, 0n);
        const confirmed = mine
          .flatMap((o) => o.contributions)
          .filter((c) => c.status === 'CONFIRMED')
          .reduce((s, c) => s + c.amount, 0n);
        return {
          id: r.id,
          roundNumber: r.roundNumber,
          status: r.status,
          opensAt: r.startsAt,
          dueAt: r.contributionDeadline,
          graceEndsAt: r.graceEndsAt,
          receiver: r.recipient ? displayNameOf(r.recipient.user.profile) : null,
          expected: Money.ofSantim(expected).toJSON(),
          confirmed: Money.ofSantim(confirmed).toJSON(),
        };
      }),
      members: memberships.map((m) => ({
        membershipId: m.id,
        displayName: displayNameOf(m.user.profile as Profile),
        position: placeOf(m.id),
        status: m.status,
      })),
      cells,
    };
  }

  /** A pot payout's screenshot, for the organizer and the receiver (60-second link, audited). */
  async payoutEvidenceUrl(principal: Principal, groupId: string, payoutRequestId: string, client: ClientInfo) {
    const { membership } = await this.access.member(groupId, principal.userId);
    const p = await this.prisma.payoutRequest.findFirst({
      where: { id: payoutRequestId, groupId },
      include: { payouts: { orderBy: { attemptNumber: 'desc' }, take: 1 } },
    });
    const fileId = p?.payouts[0]?.evidenceFileId;
    const allowed = membership.role === 'ORGANIZER' || p?.recipientMembershipId === membership.id;
    if (!p || !fileId || !allowed) throw new AppError('NOT_FOUND');
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: fileId } });
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'file.view_url_issued',
      resourceType: 'file',
      resourceId: file.id,
      groupId,
      outcome: 'SUCCESS',
      reason: `payout-evidence:${p.id}`,
      ...clientAudit(client),
    });
    return this.files.downloadUrl(file, 'payout-proof');
  }

  // ---------------------------------------------------------------- staff

  async staffPayments(q: StaffRecordQuery) {
    const cursor = decodeCursor(q.cursor);
    const where: Prisma.ContributionWhereInput = {
      ...(q.status ? { status: FROM_RECORD_STATUS[q.status as RecordStatus] } : {}),
      ...(q.from || q.to
        ? { paidAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } }
        : {}),
      obligation: {
        ...(q.groupId ? { groupId: q.groupId } : {}),
        ...(q.ekub ? { group: { name: { contains: q.ekub, mode: 'insensitive' } } } : {}),
      },
      ...(q.member ? { payer: memberMatch(q.member) } : {}),
      ...(cursor ? { id: { lt: cursor.id } } : {}),
    };
    const rows = await this.prisma.contribution.findMany({
      where,
      include: CONTRIBUTION_INCLUDE,
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (c) => ({
        id: c.id,
        ekub: c.obligation.group.name,
        groupId: c.obligation.group.id,
        roundNumber: c.obligation.round.roundNumber,
        installmentNumber: c.obligation.installmentNumber,
        payer: displayNameOf(c.payer.profile),
        payerPhone: maskPhone(c.payer.phoneE164),
        amount: Money.ofSantim(c.amount).toJSON(),
        paidAt: c.paidAt,
        recordedAt: c.createdAt,
        method: c.paymentTransactionId ? 'IN_APP' : c.offPlatformMethod,
        providerCode: c.providerCode,
        externalReference: c.externalReference,
        hasEvidence: Boolean(c.evidenceFileId),
        status: RECORD_STATUS[c.status],
        confirmedBy: confirmedBy(c, true),
        confirmedAt: c.confirmedAt,
        rejectionReason: c.rejectionReason,
      }),
      (c) => ({ id: c.id }),
    );
  }

  async staffPayouts(q: StaffRecordQuery) {
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.payoutRequest.findMany({
      where: {
        ...(q.groupId ? { groupId: q.groupId } : {}),
        ...(q.ekub ? { group: { name: { contains: q.ekub, mode: 'insensitive' } } } : {}),
        ...(q.member ? { recipient: { user: memberMatch(q.member) } } : {}),
        ...(q.from || q.to
          ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } }
          : {}),
        ...(cursor ? { id: { lt: cursor.id } } : {}),
      },
      include: PAYOUT_INCLUDE,
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    const wanted = q.status as PotStatus | undefined;
    const filtered = wanted ? rows.filter((p) => potStatus(p) === wanted) : rows;
    return toPage(
      filtered,
      q.limit,
      (p) => ({ ekub: p.group.name, groupId: p.group.id, ...this.potLine(p, null, true) }),
      (p) => ({ id: p.id }),
    );
  }

  /** A payment's screenshot for staff checking a disputed "I paid" (60-second link, audited). */
  async staffPaymentEvidence(staffId: string, contributionId: string, client: ClientInfo) {
    const c = await this.prisma.contribution.findUnique({ where: { id: contributionId } });
    if (!c?.evidenceFileId) throw new AppError('NOT_FOUND');
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: c.evidenceFileId } });
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'file.view_url_issued',
      resourceType: 'file',
      resourceId: file.id,
      outcome: 'SUCCESS',
      reason: `money-record:contribution:${c.id}`,
      ...clientAudit(client),
    });
    return this.files.staffViewUrl(staffId, file, 'payment-proof');
  }

  async staffPayoutEvidence(staffId: string, payoutRequestId: string, client: ClientInfo) {
    const p = await this.prisma.payoutRequest.findUnique({
      where: { id: payoutRequestId },
      include: { payouts: { orderBy: { attemptNumber: 'desc' }, take: 1 } },
    });
    const fileId = p?.payouts[0]?.evidenceFileId;
    if (!p || !fileId) throw new AppError('NOT_FOUND');
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: fileId } });
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'file.view_url_issued',
      resourceType: 'file',
      resourceId: file.id,
      groupId: p.groupId,
      outcome: 'SUCCESS',
      reason: `money-record:payout:${p.id}`,
      ...clientAudit(client),
    });
    return this.files.staffViewUrl(staffId, file, 'payout-proof');
  }
}

export interface StaffRecordQuery {
  groupId?: string;
  ekub?: string;
  member?: string;
  from?: Date;
  to?: Date;
  status?: string;
  limit: number;
  cursor?: string;
}

/** A member by name or phone digits. */
function memberMatch(text: string): Prisma.UserWhereInput {
  const digits = text.replace(/\D/g, '');
  return {
    OR: [
      { profile: { displayName: { contains: text, mode: 'insensitive' } } },
      { profile: { givenName: { contains: text, mode: 'insensitive' } } },
      { profile: { fatherName: { contains: text, mode: 'insensitive' } } },
      ...(digits.length >= 4 ? [{ phoneE164: { contains: digits } }] : []),
    ],
  };
}

function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  return `${phone.slice(0, 4)}•••${phone.slice(-3)}`;
}
