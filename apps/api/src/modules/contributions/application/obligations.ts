import { Injectable } from '@nestjs/common';
import type { ContributionObligation, ObligationStatus } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import type { Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { RoundsService } from '../../ekub/application/rounds.service';
import { lateFeeFor } from '../../ekub/domain/round-plan';
import { rulesFromRow } from '../../ekub/domain/rules';
import { assertTransition, OBLIGATION_TRANSITIONS } from '../../ekub/domain/state-machines';

/** Obligations a member may start settling (docs/05 §8). */
export const PAYABLE: ObligationStatus[] = ['DUE', 'OVERDUE', 'DEFAULTED'];

/** Obligation transitions caused by settlement (both operating modes). Group row already locked. */
@Injectable()
export class ObligationSettlement {
  constructor(
    private readonly clock: Clock,
    private readonly rounds: RoundsService,
    private readonly outbox: OutboxService,
  ) {}

  async lock(tx: Tx, obligationId: string): Promise<ContributionObligation> {
    await tx.$queryRaw`SELECT id FROM contribution_obligations WHERE id = ${obligationId}::uuid FOR UPDATE`;
    return tx.contributionObligation.findUniqueOrThrow({ where: { id: obligationId } });
  }

  async toProcessing(tx: Tx, ob: ContributionObligation): Promise<void> {
    await this.move(tx, ob, 'PROCESSING', {});
  }

  /** Settled: records lateness and completes the round's collection when it was the last one. */
  async settle(tx: Tx, ob: ContributionObligation, paidAt: Date): Promise<void> {
    const isLate = ob.isLate || paidAt > ob.graceEndsAt;
    await this.move(tx, ob, 'SETTLED', { settledAt: this.clock.now(), isLate, statusReason: null });
    await this.outbox.add(tx, {
      aggregateType: 'obligation',
      aggregateId: ob.id,
      eventType: 'obligation.settled',
      payload: { groupId: ob.groupId, roundId: ob.roundId, membershipId: ob.membershipId, isLate },
    });
    await this.rounds.completeCollectionIfSettled(tx, ob.roundId);
  }

  /** The settlement attempt ended without money: back to DUE, or OVERDUE (with the late fee) past grace. */
  async release(tx: Tx, ob: ContributionObligation, reason: string): Promise<void> {
    if (ob.status !== 'PROCESSING') return;
    const pastGrace = this.clock.now() >= ob.graceEndsAt;
    if (!pastGrace) {
      await this.move(tx, ob, 'DUE', { statusReason: reason });
      return;
    }
    let lateFeeDue = ob.lateFeeDue;
    if (!ob.isLate) {
      const round = await tx.round.findUniqueOrThrow({
        where: { id: ob.roundId },
        include: { ruleVersion: true },
      });
      lateFeeDue = lateFeeFor(rulesFromRow(round.ruleVersion), ob.amountDue);
    }
    await this.move(tx, ob, 'OVERDUE', { statusReason: reason, isLate: true, lateFeeDue });
    if (!ob.isLate) {
      await this.outbox.add(tx, {
        aggregateType: 'obligation',
        aggregateId: ob.id,
        eventType: 'obligation.overdue',
        payload: {
          groupId: ob.groupId,
          roundId: ob.roundId,
          membershipId: ob.membershipId,
          lateFee: Money.ofSantim(lateFeeDue).toJSON(),
        },
      });
    }
  }

  /**
   * The guarantee fund paid this missed contribution into the pot: the round can complete. The
   * member's miss stays on their trust score (the cover is counted as missed there).
   */
  async coverByGuarantee(tx: Tx, ob: ContributionObligation, reason: string): Promise<void> {
    await this.move(tx, ob, 'WAIVED', { statusReason: reason.slice(0, 500) });
    await this.rounds.completeCollectionIfSettled(tx, ob.roundId);
  }

  /** A provider chargeback took a settled contribution back (docs/07 §4.4). */
  async reopen(tx: Tx, ob: ContributionObligation, reason: string): Promise<void> {
    if (ob.status !== 'SETTLED') return;
    await this.move(tx, ob, 'OVERDUE', { statusReason: reason, settledAt: null, isLate: true });
  }

  private async move(
    tx: Tx,
    ob: ContributionObligation,
    to: ObligationStatus,
    data: { settledAt?: Date | null; isLate?: boolean; statusReason?: string | null; lateFeeDue?: bigint },
  ): Promise<void> {
    assertTransition(OBLIGATION_TRANSITIONS, ob.status, to, 'obligation');
    const updated = await tx.contributionObligation.updateMany({
      where: { id: ob.id, version: ob.version },
      data: { ...data, status: to, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new Error(`obligation ${ob.id} changed concurrently`);
  }
}
