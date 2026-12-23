import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, GuaranteeCover } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { ObligationSettlement } from '../../contributions/application/obligations';
import { lockGroupRow } from '../../ekub/application/group-access';
import { ApprovalsService } from '../../finance/application/approvals.service';
import { LedgerService } from '../../ledger/application/ledger.service';
import { companyAccounts, PlatformAccount } from '../../ledger/domain/accounts';
import { guaranteeCover, guaranteeCoverMemo } from '../../ledger/domain/templates';

/**
 * The guarantee fund: a share of every company-managed round (set by an admin as a fee schedule)
 * is set aside, and pays a member's missed contribution so the round's recipient is still paid in
 * full. One admin asks, a second approves; the member's miss stays on their trust score.
 */
@Injectable()
export class GuaranteeService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly approvals: ApprovalsService,
    private readonly ledger: LedgerService,
    private readonly obligations: ObligationSettlement,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('GUARANTEE_COVER', {
      execute: (tx, a, approverId) => this.execute(tx, a, approverId),
      rejected: async (tx, a) => {
        await tx.guaranteeCover.updateMany({
          where: { approvalRequestId: a.id, status: 'PENDING_APPROVAL' },
          data: { status: 'REJECTED', decidedAt: this.clock.now() },
        });
      },
    });
  }

  /** The fund's balance and its recent covers. */
  async overview() {
    const balance = await this.ledger.balance(PlatformAccount.GUARANTEE_FUND);
    const covers = await this.prisma.guaranteeCover.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
    return { balance: balance.toJSON(), covers: covers.map(view) };
  }

  /** A missed contribution of a company-managed Ekub that the fund may pay. */
  async request(staff: Principal, obligationId: string, reason: string, client: ClientInfo) {
    const cover = await this.prisma.inTransaction(async (tx) => {
      const found = await tx.contributionObligation.findUnique({
        where: { id: obligationId },
        select: { groupId: true },
      });
      if (!found) throw new AppError('NOT_FOUND');
      await lockGroupRow(tx, found.groupId);
      const ob = await this.obligations.lock(tx, obligationId);
      const round = await tx.round.findUniqueOrThrow({
        where: { id: ob.roundId },
        include: { ruleVersion: true },
      });
      if (round.ruleVersion.contributionCollector !== 'COMPANY') {
        throw new AppError('PAYOUT_NOT_APPLICABLE', 'The guarantee fund covers company-managed Ekubs only');
      }
      if (ob.status !== 'OVERDUE' && ob.status !== 'DEFAULTED') {
        throw new AppError('VALIDATION_FAILED', 'Only a missed contribution can be covered', {}, [
          { field: 'obligationId', code: 'NOT_MISSED' },
        ]);
      }
      const live = await tx.guaranteeCover.findFirst({
        where: { obligationId, status: { in: ['PENDING_APPROVAL', 'EXECUTED'] } },
        select: { id: true },
      });
      if (live)
        throw new AppError('CONFLICT', 'A cover is already asked for this contribution', {
          coverId: live.id,
        });
      await this.assertFunded(tx, ob.amountDue);
      const row = await tx.guaranteeCover.create({
        data: {
          obligationId,
          groupId: ob.groupId,
          roundId: ob.roundId,
          amount: ob.amountDue,
          reason,
          requestedById: staff.userId,
        },
      });
      const approval = await this.approvals.create(tx, {
        type: 'GUARANTEE_COVER',
        targetType: 'guarantee_cover',
        targetId: row.id,
        payload: { coverId: row.id, obligationId, amount: Money.ofSantim(ob.amountDue).toDecimalString() },
        reason,
        requestedById: staff.userId,
      });
      const linked = await tx.guaranteeCover.update({
        where: { id: row.id },
        data: { approvalRequestId: approval.id },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'guarantee.cover_requested',
        resourceType: 'guarantee_cover',
        resourceId: row.id,
        groupId: ob.groupId,
        outcome: 'SUCCESS',
        reason,
        changes: {
          obligationId,
          amount: Money.ofSantim(ob.amountDue).toDecimalString(),
          approvalId: approval.id,
        },
        ...clientAudit(client),
      });
      return linked;
    });
    return view(cover);
  }

  // ---------------------------------------------------------------- internals

  /** Second admin approved: the fund pays the pot, the contribution is closed as covered. */
  private async execute(tx: Tx, a: ApprovalRequest, approverId: string) {
    const { coverId } = a.payload as { coverId: string };
    const cover = await tx.guaranteeCover.findUniqueOrThrow({ where: { id: coverId } });
    if (cover.status !== 'PENDING_APPROVAL') throw new AppError('CONFLICT', 'This cover was already decided');
    await lockGroupRow(tx, cover.groupId);
    const ob = await this.obligations.lock(tx, cover.obligationId);
    if (ob.status !== 'OVERDUE' && ob.status !== 'DEFAULTED') {
      throw new AppError('CONFLICT', 'The member paid or the contribution changed: no cover needed');
    }
    await this.assertFunded(tx, cover.amount);
    for (const def of companyAccounts()) await this.ledger.ensureAccount(tx, def);
    await this.ledger.ensureGroupAccounts(tx, cover.groupId, true);
    await this.ledger.ensureGroupAccounts(tx, cover.groupId, false);
    const amount = Money.ofSantim(cover.amount);
    const actor = { type: 'STAFF' as const, id: approverId };
    const posted = await this.ledger.post(
      tx,
      guaranteeCover({ approvalId: a.id, groupId: cover.groupId, amount }),
      actor,
    );
    await this.ledger.post(
      tx,
      guaranteeCoverMemo({ approvalId: a.id, groupId: cover.groupId, amount }),
      actor,
    );
    await this.obligations.coverByGuarantee(tx, ob, 'Paid by the guarantee fund');
    await tx.guaranteeCover.update({
      where: { id: cover.id },
      data: { status: 'EXECUTED', ledgerTransactionId: posted.id, decidedAt: this.clock.now() },
    });
    return { coverId: cover.id, ledgerTransactionId: posted.id };
  }

  private async assertFunded(tx: Tx, amount: bigint) {
    const fund = await this.ledger.balance(PlatformAccount.GUARANTEE_FUND, { db: tx });
    if (fund.santim < amount) {
      throw new AppError('LEDGER_INSUFFICIENT_BALANCE', 'The guarantee fund does not hold enough', {
        available: fund.toJSON(),
      });
    }
  }
}

function view(c: GuaranteeCover) {
  return {
    id: c.id,
    obligationId: c.obligationId,
    groupId: c.groupId,
    roundId: c.roundId,
    amount: Money.ofSantim(c.amount).toJSON(),
    status: c.status,
    reason: c.reason,
    approvalRequestId: c.approvalRequestId,
    requestedById: c.requestedById,
    decidedAt: c.decidedAt,
    createdAt: c.createdAt,
  };
}
