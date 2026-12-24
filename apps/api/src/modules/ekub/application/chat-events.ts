import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/persistence/prisma.service';
import type { ChatEvent } from './chat.service';
import { displayNameOf } from './group-access';

interface EventJob {
  eventId: string;
  payload: Record<string, unknown>;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/**
 * Posts what happened in an Ekub into its chat, from the same outbox events that notify members:
 * joins, confirmed payments, rounds, payouts and announcements. One message per event id, so a
 * replayed event never posts twice. Draws post their own messages as they are held.
 */
@Injectable()
export class ChatEvents {
  constructor(private readonly prisma: PrismaService) {}

  async fromOutbox(type: string, e: EventJob): Promise<boolean> {
    const posted = await this.eventFor(type, e.payload ?? {});
    if (!posted) return false;
    const rows = await this.prisma.chatMessage.createMany({
      data: [
        {
          groupId: posted.groupId,
          kind: 'EVENT',
          event: posted.event as object,
          dedupeKey: `outbox:${e.eventId}`,
        },
      ],
      skipDuplicates: true,
    });
    return rows.count > 0;
  }

  private async eventFor(
    type: string,
    p: Record<string, unknown>,
  ): Promise<{ groupId: string; event: ChatEvent } | null> {
    switch (type) {
      case 'membership.confirmed': {
        const groupId = str(p.groupId);
        const userId = str(p.userId);
        if (!groupId || !userId) return null;
        return { groupId, event: { type: 'MEMBER_JOINED', displayName: await this.nameOf(userId) } };
      }
      case 'contribution.confirmed': {
        const ob = await this.prisma.contributionObligation.findUnique({
          where: { id: str(p.obligationId) ?? '00000000-0000-0000-0000-000000000000' },
          select: {
            groupId: true,
            isLate: true,
            round: { select: { roundNumber: true } },
            membership: { select: { user: { select: { profile: true } } } },
          },
        });
        if (!ob) return null;
        return {
          groupId: ob.groupId,
          event: {
            type: 'PAYMENT_CONFIRMED',
            displayName: displayNameOf(ob.membership.user.profile),
            roundNumber: ob.round.roundNumber,
            late: ob.isLate,
          },
        };
      }
      case 'round.opened': {
        const groupId = str(p.groupId);
        const roundNumber = Number(p.roundNumber);
        if (!groupId || !Number.isInteger(roundNumber)) return null;
        const due = await this.prisma.contributionObligation.findFirst({
          where: { groupId, round: { roundNumber } },
          select: { dueAt: true },
          orderBy: { dueAt: 'asc' },
        });
        return {
          groupId,
          event: { type: 'ROUND_OPENED', roundNumber, dueAt: due?.dueAt.toISOString() ?? null },
        };
      }
      case 'round.completed': {
        const groupId = str(p.groupId);
        const roundNumber = Number(p.roundNumber);
        if (!groupId || !Number.isInteger(roundNumber)) return null;
        const round = await this.prisma.round.findFirst({
          where: { groupId, roundNumber },
          select: { recipient: { select: { user: { select: { profile: true } } } } },
        });
        return {
          groupId,
          event: {
            type: 'ROUND_COMPLETED',
            roundNumber,
            recipient: round?.recipient ? displayNameOf(round.recipient.user.profile) : null,
          },
        };
      }
      case 'group.completed': {
        const groupId = str(p.groupId);
        return groupId ? { groupId, event: { type: 'EKUB_COMPLETED' } } : null;
      }
      case 'group.announcement_posted': {
        const a = await this.prisma.announcement.findUnique({
          where: { id: str(p.announcementId) ?? '00000000-0000-0000-0000-000000000000' },
          select: { groupId: true, title: true, deletedAt: true },
        });
        if (!a || a.deletedAt) return null;
        return { groupId: a.groupId, event: { type: 'ANNOUNCEMENT', title: a.title } };
      }
      default:
        return null;
    }
  }

  private async nameOf(userId: string): Promise<string> {
    const profile = await this.prisma.userProfile.findUnique({ where: { userId } });
    return displayNameOf(profile);
  }
}
