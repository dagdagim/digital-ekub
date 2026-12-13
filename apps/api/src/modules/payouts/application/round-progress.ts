import { Injectable, Logger } from '@nestjs/common';
import type { Round } from '@prisma/client';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import { lockGroupRow } from '../../ekub/application/group-access';
import { MembershipEngine } from '../../ekub/application/membership-engine';
import { RoundsService } from '../../ekub/application/rounds.service';
import { assertTransition, GROUP_TRANSITIONS } from '../../ekub/domain/state-machines';
import { LedgerService } from '../../ledger/application/ledger.service';
import { Accounts } from '../../ledger/domain/accounts';

const BATCH = 200;

/** Round and group progression after collection (docs/06 §4, docs/07 §4). */
@Injectable()
export class RoundProgress {
  private readonly logger = new Logger('RoundProgress');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly rounds: RoundsService,
    private readonly engine: MembershipEngine,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /**
   * payouts.advance-rounds: a collected round where members paid the recipient directly is done;
   * otherwise it becomes PAYOUT_PENDING at its scheduled payout time (the organizer then requests).
   */
  async advance(): Promise<number> {
    const now = this.clock.now();
    const due = await this.prisma.round.findMany({
      where: { status: 'COLLECTION_COMPLETE', group: { status: 'ACTIVE' } },
      include: { ruleVersion: { select: { contributionCollector: true } } },
      take: BATCH,
    });
    let moved = 0;
    for (const r of due) {
      const direct = r.ruleVersion.contributionCollector === 'RECIPIENT_DIRECT';
      if (!direct && r.scheduledPayoutAt > now) continue;
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, r.groupId);
        const round = await tx.round.findUniqueOrThrow({ where: { id: r.id } });
        if (round.status !== 'COLLECTION_COMPLETE') return;
        if (direct) {
          await this.complete(tx, round);
        } else {
          await this.rounds.roundTo(tx, round, 'PAYOUT_PENDING');
          await this.outbox.add(tx, {
            aggregateType: 'round',
            aggregateId: round.id,
            eventType: 'round.payout_pending',
            payload: { groupId: round.groupId, roundNumber: round.roundNumber },
          });
        }
        moved++;
      });
    }
    return moved;
  }

  /** Brings a round to PAYOUT_PENDING when a request is made before the tick moved it. */
  async toPayoutPending(tx: Tx, round: Round): Promise<Round> {
    if (round.status === 'COLLECTION_COMPLETE') {
      await this.rounds.roundTo(tx, round, 'PAYOUT_PENDING');
      return tx.round.findUniqueOrThrow({ where: { id: round.id } });
    }
    return round;
  }

  async inProgress(tx: Tx, roundId: string): Promise<void> {
    const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
    if (round.status === 'PAYOUT_PENDING') await this.rounds.roundTo(tx, round, 'PAYOUT_IN_PROGRESS');
  }

  /** A payout attempt ended without paying: the round waits for a new request. */
  async backToPending(tx: Tx, roundId: string): Promise<void> {
    const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
    if (round.status === 'PAYOUT_IN_PROGRESS') await this.rounds.roundTo(tx, round, 'PAYOUT_PENDING');
  }

  /** The recipient was paid (or paid directly): the round completes, and the group with its last round. */
  async complete(tx: Tx, round: Round): Promise<void> {
    let current = round;
    if (current.status === 'PAYOUT_PENDING') {
      await this.rounds.roundTo(tx, current, 'PAYOUT_IN_PROGRESS');
      current = await tx.round.findUniqueOrThrow({ where: { id: round.id } });
    }
    if (current.status === 'COMPLETED') return;
    await this.rounds.roundTo(tx, current, 'COMPLETED', { completedAt: this.clock.now() });
    await this.outbox.add(tx, {
      aggregateType: 'round',
      aggregateId: round.id,
      eventType: 'round.completed',
      payload: { groupId: round.groupId, roundNumber: round.roundNumber },
    });
    await this.completeGroupIfDone(tx, round.groupId);
  }

  async completeById(tx: Tx, roundId: string): Promise<void> {
    await this.complete(tx, await tx.round.findUniqueOrThrow({ where: { id: roundId } }));
  }

  /** A provider reversed the payout: the round needs a new payout (docs/07 §4.4). */
  async reopen(tx: Tx, roundId: string): Promise<void> {
    const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
    if (round.status === 'COMPLETED') {
      await this.rounds.roundTo(tx, round, 'PAYOUT_PENDING', {
        completedAt: null,
        statusReason: 'PAYOUT_REVERSED',
      });
    } else {
      await this.backToPending(tx, roundId);
    }
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: round.groupId } });
    if (group.status === 'COMPLETED') {
      // The group was already wound up: operations must handle this by hand.
      await tx.riskEvent.create({
        data: {
          type: 'PAYOUT_REVERSED_AFTER_COMPLETION',
          severity: 'CRITICAL',
          groupId: group.id,
          details: { roundId },
        },
      });
    }
  }

  private async completeGroupIfDone(tx: Tx, groupId: string): Promise<void> {
    const open = await tx.round.count({ where: { groupId, status: { notIn: ['COMPLETED', 'CANCELLED'] } } });
    if (open > 0) return;
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    if (group.status !== 'ACTIVE') return;
    assertTransition(GROUP_TRANSITIONS, group.status, 'COMPLETED', 'group');
    await tx.ekubGroup.update({
      where: { id: groupId },
      data: { status: 'COMPLETED', completedAt: this.clock.now() },
    });
    const members = await tx.membership.findMany({
      where: { groupId, status: { in: ['ACTIVE', 'SUSPENDED'] } },
    });
    for (const m of members) {
      await tx.membership.update({
        where: { id: m.id },
        data: { status: 'COMPLETED', endedAt: this.clock.now(), version: { increment: 1 } },
      });
      await this.engine.event(
        tx,
        m.id,
        'COMPLETED',
        m.status,
        'COMPLETED',
        { type: 'SYSTEM', id: null },
        {
          reason: 'GROUP_COMPLETED',
        },
      );
    }
    if (group.operatingMode !== 'TRACKING') {
      const residual = await this.ledger.balance(Accounts.custodyPool(groupId), { db: tx });
      if (!residual.isZero()) {
        await tx.riskEvent.create({
          data: {
            type: 'GROUP_POOL_RESIDUAL',
            severity: 'HIGH',
            groupId,
            details: { residualSantim: residual.santim.toString() },
          },
        });
      }
    }
    await this.outbox.add(tx, {
      aggregateType: 'group',
      aggregateId: groupId,
      eventType: 'group.completed',
      payload: { groupId },
    });
    await this.audit.record(tx, {
      actorType: 'SYSTEM',
      actorId: null,
      action: 'ekub.completed',
      resourceType: 'ekub_group',
      resourceId: groupId,
      groupId,
      outcome: 'SUCCESS',
    });
    this.logger.log({ groupId }, 'group completed');
  }
}
