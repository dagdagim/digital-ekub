import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import type { Principal } from '../../auth/domain/principal';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { displayNameOf, GroupAccess, isUuid } from './group-access';

/** What the app posts into a group's chat. Facts only: names, turns, rounds, times. */
export type ChatEvent =
  | { type: 'MEMBER_JOINED'; displayName: string }
  | { type: 'PAYMENT_CONFIRMED'; displayName: string; roundNumber: number; late: boolean }
  | { type: 'ROUND_OPENED'; roundNumber: number; dueAt: string | null }
  | { type: 'ROUND_COMPLETED'; roundNumber: number; recipient: string | null }
  | { type: 'EKUB_COMPLETED' }
  | { type: 'ANNOUNCEMENT'; title: string }
  | { type: 'LIVE_DRAW_ANNOUNCED'; liveDrawId: string; startsAt: string; commitment: string }
  | { type: 'LIVE_DRAW_CANCELLED'; liveDrawId: string }
  | { type: 'LIVE_DRAW_FAILED'; liveDrawId: string; reason: string }
  | {
      type: 'DRAW_HELD';
      drawId: string;
      live: boolean;
      revealAt: string | null;
      turns: Array<{ position: number; displayName: string }>;
    };

export const CHAT_MAX_LENGTH = 1000;
const PAGE = 50;
const POLL_PAGE = 100;
/** Groups whose chat is closed for new messages (still readable). */
const CLOSED = new Set(['CANCELLED', 'ARCHIVED']);

type Row = Prisma.ChatMessageGetPayload<{
  include: { membership: { select: { userId: true; role: true; user: { select: { profile: true } } } } };
}>;

/**
 * The Ekub's group chat. Phones poll for messages after the newest they hold while the chat is
 * open (uuidv7 ids sort by time), and a push brings people back when it is closed.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccess,
    private readonly outbox: OutboxService,
  ) {}

  /** Posts an event from the app; the dedupe key makes a retried event post once. */
  async postEvent(
    db: Tx | PrismaService,
    groupId: string,
    dedupeKey: string,
    event: ChatEvent,
  ): Promise<void> {
    await db.chatMessage.createMany({
      data: [{ groupId, kind: 'EVENT', event: event as object, dedupeKey: dedupeKey.slice(0, 120) }],
      skipDuplicates: true,
    });
  }

  /**
   * Messages, oldest first: the newest page by default, `after` for what is new since (polling),
   * `before` for older history.
   */
  async list(principal: Principal, groupId: string, q: { after?: string; before?: string }) {
    const { group, membership } = await this.access.member(groupId, principal.userId);
    for (const [field, v] of [
      ['after', q.after],
      ['before', q.before],
    ] as const) {
      if (v !== undefined && !isUuid(v))
        throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field, code: 'INVALID' }]);
    }
    const include = {
      membership: { select: { userId: true, role: true, user: { select: { profile: true } } } },
    } as const;
    let rows: Row[];
    let hasOlder: boolean;
    if (q.after) {
      rows = await this.prisma.chatMessage.findMany({
        where: { groupId, id: { gt: q.after } },
        orderBy: { id: 'asc' },
        take: POLL_PAGE,
        include,
      });
      hasOlder = true;
    } else {
      const newest = await this.prisma.chatMessage.findMany({
        where: { groupId, ...(q.before ? { id: { lt: q.before } } : {}) },
        orderBy: { id: 'desc' },
        take: PAGE + 1,
        include,
      });
      hasOlder = newest.length > PAGE;
      rows = newest.slice(0, PAGE).reverse();
    }
    const read = await this.prisma.chatRead.findUnique({ where: { membershipId: membership.id } });
    return {
      messages: rows.map((r) => view(r, principal.userId)),
      hasOlder,
      lastReadId: read?.lastReadId ?? null,
      unread: await this.unread(groupId, membership.id, read?.lastReadId ?? null),
      canSend: LIVE_MEMBERSHIP.includes(membership.status) && !CLOSED.has(group.status),
      serverTime: new Date(),
    };
  }

  async send(principal: Principal, groupId: string, input: { body: string; clientId: string }) {
    const body = cleanBody(input.body);
    if (!body) {
      throw new AppError('VALIDATION_FAILED', 'Write a message first', {}, [
        { field: 'body', code: 'EMPTY' },
      ]);
    }
    if (body.length > CHAT_MAX_LENGTH) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'body', code: 'TOO_LONG' }]);
    }
    const { group, membership } = await this.access.member(groupId, principal.userId, {
      statuses: LIVE_MEMBERSHIP,
    });
    if (CLOSED.has(group.status)) throw new AppError('INVALID_GROUP_STATE');
    const include = {
      membership: { select: { userId: true, role: true, user: { select: { profile: true } } } },
    } as const;
    // A retried send (same clientId) returns the message it already made.
    const existing = await this.prisma.chatMessage.findUnique({
      where: { membershipId_clientId: { membershipId: membership.id, clientId: input.clientId } },
      include,
    });
    if (existing) return view(existing, principal.userId);
    const row = await this.prisma.inTransaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: { groupId, membershipId: membership.id, kind: 'TEXT', body, clientId: input.clientId },
        include,
      });
      // Your own message is read by you.
      await tx.chatRead.upsert({
        where: { membershipId: membership.id },
        create: { membershipId: membership.id, lastReadId: created.id },
        update: { lastReadId: created.id },
      });
      await this.outbox.add(tx, {
        aggregateType: 'group',
        aggregateId: groupId,
        eventType: 'chat.message_posted',
        payload: { groupId, messageId: created.id, authorUserId: principal.userId },
      });
      return created;
    });
    return view(row, principal.userId);
  }

  /** Authors remove their own messages; the organizer and group admins remove any member's. */
  async remove(principal: Principal, groupId: string, messageId: string) {
    const { membership } = await this.access.member(groupId, principal.userId, { statuses: LIVE_MEMBERSHIP });
    const msg = isUuid(messageId)
      ? await this.prisma.chatMessage.findFirst({ where: { id: messageId, groupId } })
      : null;
    if (!msg) throw new AppError('NOT_FOUND');
    if (msg.kind !== 'TEXT') throw new AppError('FORBIDDEN', 'Messages from the app stay in the chat');
    const own = msg.membershipId === membership.id;
    const moderator = membership.role === 'ORGANIZER' || membership.role === 'GROUP_ADMIN';
    if (!own && !moderator) throw new AppError('FORBIDDEN');
    if (!msg.deletedAt) {
      await this.prisma.chatMessage.update({
        where: { id: msg.id },
        data: { deletedAt: new Date(), deletedById: principal.userId, body: null },
      });
    }
  }

  /** Marks the chat read up to a message (never backwards). */
  async markRead(principal: Principal, groupId: string, messageId: string) {
    const { membership } = await this.access.member(groupId, principal.userId);
    const msg = isUuid(messageId)
      ? await this.prisma.chatMessage.findFirst({ where: { id: messageId, groupId }, select: { id: true } })
      : null;
    if (!msg) throw new AppError('NOT_FOUND');
    await this.prisma.$executeRaw`
      INSERT INTO chat_reads (membership_id, last_read_id, updated_at)
      VALUES (${membership.id}::uuid, ${msg.id}::uuid, now())
      ON CONFLICT (membership_id) DO UPDATE
        SET last_read_id = GREATEST(chat_reads.last_read_id, EXCLUDED.last_read_id), updated_at = now()`;
    const read = await this.prisma.chatRead.findUniqueOrThrow({ where: { membershipId: membership.id } });
    return {
      lastReadId: read.lastReadId,
      unread: await this.unread(groupId, membership.id, read.lastReadId),
    };
  }

  async unread(groupId: string, membershipId: string, lastReadId: string | null): Promise<number> {
    return unreadCount(this.prisma, groupId, membershipId, lastReadId);
  }

  /** Unread count for a member, by membership (group view badge). */
  async unreadFor(groupId: string, membershipId: string): Promise<number> {
    return chatUnread(this.prisma, groupId, membershipId);
  }
}

/** Unread messages for a member, from their read mark (the group view's chat badge). */
export async function chatUnread(
  db: Tx | PrismaService,
  groupId: string,
  membershipId: string,
): Promise<number> {
  const read = await db.chatRead.findUnique({ where: { membershipId } });
  return unreadCount(db, groupId, membershipId, read?.lastReadId ?? null);
}

/** Messages after the read mark, other than the member's own (capped: the badge shows 99+). */
async function unreadCount(
  db: Tx | PrismaService,
  groupId: string,
  membershipId: string,
  lastReadId: string | null,
): Promise<number> {
  const [row] = await db.$queryRaw<Array<{ n: bigint }>>`
      SELECT count(*) AS n FROM (
        SELECT 1 FROM chat_messages
         WHERE group_id = ${groupId}::uuid
           AND deleted_at IS NULL
           AND membership_id IS DISTINCT FROM ${membershipId}::uuid
           AND (${lastReadId}::uuid IS NULL OR id > ${lastReadId}::uuid)
         LIMIT 100) t`;
  return Number(row?.n ?? 0);
}

/** Trims, drops control characters (keeps line breaks) and runs of blank lines. */
export function cleanBody(raw: string): string {
  return (
    raw
      .replace(/\r\n?/g, '\n')
      // Control characters (not the line break) and invisible direction marks.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

function view(r: Row, userId: string) {
  const deleted = r.deletedAt !== null;
  return {
    id: r.id,
    kind: r.kind,
    mine: r.membership?.userId === userId,
    author: r.membership
      ? {
          membershipId: r.membershipId!,
          displayName: displayNameOf(r.membership.user.profile),
          role: r.membership.role,
        }
      : null,
    body: deleted ? null : r.body,
    event: r.event as Record<string, unknown> | null,
    deleted,
    createdAt: r.createdAt,
  };
}
