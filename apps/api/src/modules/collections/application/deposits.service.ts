import { Injectable } from '@nestjs/common';
import { trustForUsers } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import type { Principal } from '../../auth/domain/principal';
import { ContributionsService } from '../../contributions/application/contributions.service';
import { displayNameOf } from '../../ekub/application/group-access';

/**
 * The staff queue of transfers into company accounts: contributions of company-managed Ekubs.
 * Staff see who paid, how much was due, the transaction ID, the screenshot (audited link), the
 * payer's KYC level and trust score, and any warning flags, then approve or reject with a reason.
 */
@Injectable()
export class DepositsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contributions: ContributionsService,
  ) {}

  async list(q: { status: 'PENDING' | 'APPROVED' | 'REJECTED'; limit: number; cursor?: string }) {
    const cursor = decodeCursor(q.cursor);
    const status =
      q.status === 'PENDING' ? 'PENDING_ATTESTATION' : q.status === 'APPROVED' ? 'CONFIRMED' : 'REJECTED';
    const rows = await this.prisma.contribution.findMany({
      where: {
        status,
        obligation: { round: { ruleVersion: { contributionCollector: 'COMPANY' } } },
        ...(cursor ? { id: q.status === 'PENDING' ? { gt: cursor.id } : { lt: cursor.id } } : {}),
      },
      include: {
        obligation: {
          include: { round: { select: { roundNumber: true } }, group: { select: { id: true, name: true } } },
        },
        payer: { select: { id: true, phoneE164: true, kycLevel: true, profile: true } },
        attestations: { where: { role: 'PLATFORM' }, select: { attesterUserId: true, createdAt: true } },
      },
      // Oldest first while waiting (fairness); newest first in the history.
      orderBy: { id: q.status === 'PENDING' ? 'asc' : 'desc' },
      take: q.limit + 1,
    });
    const trust = await trustForUsers(this.prisma, [...new Set(rows.map((r) => r.payerUserId))]);
    return toPage(
      rows,
      q.limit,
      (c) => ({
        id: c.id,
        status: c.status,
        group: { id: c.obligation.group.id, name: c.obligation.group.name },
        roundNumber: c.obligation.round.roundNumber,
        payer: {
          id: c.payer.id,
          name: displayNameOf(c.payer.profile),
          phoneMasked: c.payer.phoneE164 ? maskPhone(c.payer.phoneE164) : null,
          kycLevel: c.payer.kycLevel,
          trust: trust.get(c.payerUserId)!,
        },
        amount: Money.ofSantim(c.amount).toJSON(),
        expected: Money.ofSantim(c.obligation.amountDue + c.obligation.lateFeeDue).toJSON(),
        providerCode: c.providerCode,
        externalReference: c.externalReference,
        hasEvidence: Boolean(c.evidenceFileId),
        riskFlags: c.riskFlags,
        rejectionReason: c.rejectionReason,
        paidAt: c.paidAt,
        recordedAt: c.createdAt,
        decidedAt: c.attestations[0]?.createdAt ?? null,
      }),
      (c) => ({ id: c.id }),
    );
  }

  evidenceUrl(staff: Principal, id: string, client: ClientInfo) {
    return this.contributions.staffEvidenceUrl(staff, id, client);
  }

  async decide(
    staff: Principal,
    id: string,
    input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
    client: ClientInfo,
  ) {
    if (input.decision === 'REJECT' && (input.reason?.trim().length ?? 0) < 3) {
      throw new AppError('REJECTION_REASON_REQUIRED');
    }
    return this.contributions.staffDecide(
      staff,
      id,
      { decision: input.decision === 'APPROVE' ? 'CONFIRM' : 'DENY', reason: input.reason },
      client,
    );
  }
}
