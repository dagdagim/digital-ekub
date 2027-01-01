import type { AttesterRole, ContributionCollector } from '@prisma/client';

export interface AttestationContext {
  payerUserId: string;
  organizerUserId: string;
  collector: ContributionCollector;
  /** The round's payout recipient (null before allocation). */
  recipientUserId: string | null;
  /** ACTIVE members of the group, used only when nobody else independent exists. */
  activeMemberUserIds: string[];
  recordedAt: Date;
  now: Date;
  escalationDays: number;
}

export interface Counterparty {
  userId: string | null;
  role: AttesterRole;
}

/** The person this round's money goes to (organizer or round recipient); null for company accounts. */
export function collectorOf(
  ctx: Pick<AttestationContext, 'collector' | 'organizerUserId' | 'recipientUserId'>,
): string | null {
  if (ctx.collector === 'COMPANY') return null;
  return ctx.collector === 'ORGANIZER' ? ctx.organizerUserId : ctx.recipientUserId;
}

/**
 * The payer is the person the money goes to (the organizer paying in an organizer-collected Ekub,
 * or the round's recipient paying their own share): nothing changes hands, so nobody else is asked
 * to confirm it. Company accounts are always checked by staff.
 */
export function paysOwnShare(
  ctx: Pick<AttestationContext, 'collector' | 'organizerUserId' | 'recipientUserId' | 'payerUserId'>,
): boolean {
  return collectorOf(ctx) === ctx.payerUserId;
}

/**
 * Who must confirm an off-platform contribution (docs/07 §2.2): the person who received the money
 * (the round's recipient, or the organizer when the organizer collects). Never the payer: when
 * the collector is the payer, the organizer confirms; when both are the payer, any other active
 * member may. Company-managed Ekubs are confirmed by staff only (role PLATFORM), never by members.
 */
export function counterpartyFor(ctx: AttestationContext): Counterparty {
  // Company-managed: the money went to a company account, so only staff can confirm it.
  if (ctx.collector === 'COMPANY') return { userId: null, role: 'PLATFORM' };
  const collectorId = ctx.collector === 'ORGANIZER' ? ctx.organizerUserId : ctx.recipientUserId;
  if (collectorId && collectorId !== ctx.payerUserId) {
    return { userId: collectorId, role: ctx.collector === 'ORGANIZER' ? 'ORGANIZER' : 'RECIPIENT' };
  }
  if (ctx.organizerUserId !== ctx.payerUserId) return { userId: ctx.organizerUserId, role: 'ORGANIZER' };
  return { userId: null, role: 'RECIPIENT' };
}

/** The role a user attests in, or null when they may not attest this contribution. */
export function attesterRole(ctx: AttestationContext, userId: string): AttesterRole | null {
  if (userId === ctx.payerUserId || ctx.collector === 'COMPANY') return null;
  const cp = counterpartyFor(ctx);
  if (cp.userId === userId) return cp.role;
  if (cp.userId === null) return ctx.activeMemberUserIds.includes(userId) ? 'RECIPIENT' : null;
  // Tie-break: after the escalation window the organizer may attest (never their own payment).
  const escalated = ctx.now.getTime() - ctx.recordedAt.getTime() >= ctx.escalationDays * 86_400_000;
  if (escalated && userId === ctx.organizerUserId) return 'ORGANIZER';
  return null;
}
