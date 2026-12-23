import type { GroupStatus, MembershipStatus, ObligationStatus, RoundStatus } from '@prisma/client';
import { InvariantViolation } from '../../../common/errors/app-error';

/**
 * Explicit transition tables (docs/06 §2–§5). Any transition not listed is illegal and
 * throws: services never write a status without passing through these tables.
 */
type Table<S extends string> = Readonly<Record<S, readonly S[]>>;

export const GROUP_TRANSITIONS: Table<GroupStatus> = {
  DRAFT: ['RECRUITING', 'PENDING_REVIEW', 'CANCELLED'],
  PENDING_REVIEW: ['RECRUITING', 'DRAFT', 'CANCELLED'],
  RECRUITING: ['READY', 'CANCELLED'],
  READY: ['RECRUITING', 'ACTIVE', 'CANCELLED'],
  ACTIVE: ['SUSPENDED', 'COMPLETED', 'TERMINATED'],
  SUSPENDED: ['ACTIVE', 'TERMINATED'],
  COMPLETED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
  TERMINATED: [],
};

export const MEMBERSHIP_TRANSITIONS: Table<MembershipStatus> = {
  PENDING_CONFIRMATION: ['CONFIRMED', 'EXITED', 'REMOVED'],
  CONFIRMED: ['PENDING_CONFIRMATION', 'EXITED', 'REMOVED', 'ACTIVE'],
  ACTIVE: ['SUSPENDED', 'REPLACED', 'COMPLETED'],
  SUSPENDED: ['ACTIVE', 'REMOVED', 'COMPLETED'],
  EXITED: [],
  REMOVED: [],
  REPLACED: [],
  COMPLETED: [],
};

export const ROUND_TRANSITIONS: Table<RoundStatus> = {
  SCHEDULED: ['COLLECTING', 'CANCELLED'],
  COLLECTING: ['COLLECTION_COMPLETE', 'OVERDUE', 'SUSPENDED'],
  OVERDUE: ['COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'SUSPENDED'],
  COLLECTION_COMPLETE: ['PAYOUT_PENDING', 'COMPLETED'],
  PAYOUT_PENDING: ['PAYOUT_IN_PROGRESS', 'SUSPENDED'],
  PAYOUT_IN_PROGRESS: ['PAYOUT_PENDING', 'COMPLETED'],
  SUSPENDED: ['COLLECTING', 'PAYOUT_PENDING', 'CANCELLED'],
  COMPLETED: ['PAYOUT_PENDING'], // only a provider-evidenced payout reversal (docs/07 §4.4)
  CANCELLED: [],
};

export const OBLIGATION_TRANSITIONS: Table<ObligationStatus> = {
  SCHEDULED: ['DUE', 'CANCELLED'],
  DUE: ['PROCESSING', 'OVERDUE', 'WAIVED'],
  PROCESSING: ['DUE', 'SETTLED', 'OVERDUE'],
  OVERDUE: ['PROCESSING', 'DEFAULTED', 'WAIVED'],
  DEFAULTED: ['PROCESSING', 'WAIVED'], // WAIVED: the guarantee fund covered it
  SETTLED: ['OVERDUE'], // only a provider-evidenced chargeback (docs/07 §4.4)
  WAIVED: [],
  CANCELLED: [],
};

export function canTransition<S extends string>(table: Table<S>, from: S, to: S): boolean {
  return table[from].includes(to);
}

export function assertTransition<S extends string>(table: Table<S>, from: S, to: S, what: string): void {
  if (!canTransition(table, from, to))
    throw new InvariantViolation(`illegal ${what} transition ${from} → ${to}`);
}

/** All states that can reach `to` in one step: used as `status IN (...)` guards in bulk updates. */
export function sourcesOf<S extends string>(table: Table<S>, to: S): S[] {
  return (Object.keys(table) as S[]).filter((s) => table[s].includes(to));
}

export const LIVE_MEMBERSHIP: MembershipStatus[] = [
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'ACTIVE',
  'SUSPENDED',
];
export const PRE_ACTIVATION: GroupStatus[] = ['DRAFT', 'PENDING_REVIEW', 'RECRUITING', 'READY'];
export const OPEN_APPLICATION = ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] as const;
export const UNSETTLED_OBLIGATION: ObligationStatus[] = [
  'SCHEDULED',
  'DUE',
  'PROCESSING',
  'OVERDUE',
  'DEFAULTED',
];

/** Group statuses after which nothing about the group can change. */
export const TERMINAL_GROUP: readonly GroupStatus[] = ['CANCELLED', 'COMPLETED', 'CLOSED', 'TERMINATED'];
