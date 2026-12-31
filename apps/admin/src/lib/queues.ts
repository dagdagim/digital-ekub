import type { IconName } from '@digital-ekub/web-kit/ui';

const A = '/api/v1/admin';

/** Work that waits for staff: a filtered list, counted on the home page and in the menu. */
export interface Queue {
  section: string;
  op: string;
  query: Record<string, string>;
  icon: IconName;
  /** What waits, for one and for many: "ID check", "ID checks". */
  one: string;
  many: string;
  /** What to do about it. */
  todo: string;
  cta: string;
  /** Money or safety is at stake: shown first and in red. */
  urgent?: boolean;
  /** The time since which the first one waits. */
  sinceField?: string;
  /** A permission needed besides reading the list: only people who can act on it count it. */
  needs?: string;
}

export const QUEUES: Queue[] = [
  {
    section: 'payouts',
    op: `GET ${A}/payouts`,
    query: { status: 'FAILED' },
    icon: 'wallet',
    one: 'payout failed',
    many: 'payouts failed',
    todo: 'Someone did not get their pot. See why, then try again.',
    cta: 'Look',
    urgent: true,
    sinceField: 'createdAt',
  },
  {
    section: 'alerts',
    op: `GET ${A}/operations/alerts`,
    query: { status: 'OPEN' },
    icon: 'bell',
    one: 'system alert',
    many: 'system alerts',
    todo: 'Something in the system needs a technician.',
    cta: 'Look',
    urgent: true,
  },
  {
    section: 'dead-letters',
    op: `GET ${A}/operations/dead-letters`,
    query: { status: 'OPEN', financial: 'true' },
    icon: 'inbox',
    one: 'failed job about money',
    many: 'failed jobs about money',
    todo: 'Try it again, or set it aside with a reason.',
    cta: 'Look',
    urgent: true,
    sinceField: 'createdAt',
  },
  {
    section: 'disputes',
    op: `GET ${A}/disputes`,
    query: { overdue: 'true' },
    icon: 'scale',
    one: 'late dispute',
    many: 'late disputes',
    todo: 'The promised time to answer has passed.',
    cta: 'Answer',
    urgent: true,
  },
  {
    section: 'disputes',
    op: `GET ${A}/disputes`,
    query: { status: 'ESCALATED' },
    icon: 'scale',
    one: 'escalated dispute',
    many: 'escalated disputes',
    todo: 'A colleague passed it up for a decision.',
    cta: 'Answer',
    sinceField: 'createdAt',
  },
  {
    section: 'risk',
    op: `GET ${A}/risk-events`,
    query: { status: 'OPEN', blocking: 'true' },
    icon: 'flag',
    one: 'warning that holds a payout',
    many: 'warnings that hold payouts',
    todo: 'The money waits until someone looks at it.',
    cta: 'Look',
    sinceField: 'createdAt',
  },
  {
    section: 'kyc',
    op: `GET ${A}/kyc/queue`,
    query: { status: 'SUBMITTED' },
    icon: 'shield',
    one: 'ID check',
    many: 'ID checks',
    todo: 'Compare the photo of the ID with the name and date of birth.',
    cta: 'Check',
    sinceField: 'submittedAt',
  },
  {
    section: 'manual-payments',
    op: `GET ${A}/manual-payments`,
    query: { status: 'PENDING' },
    icon: 'receipt',
    one: 'transfer to check',
    many: 'transfers to check',
    todo: 'A customer paid us and waits. Find the transaction ID in our account.',
    cta: 'Check',
    sinceField: 'createdAt',
  },
  {
    section: 'deposits',
    op: `GET ${A}/deposits`,
    query: { status: 'PENDING' },
    icon: 'coins',
    one: 'company Ekub payment to check',
    many: 'company Ekub payments to check',
    todo: 'A member paid into our account. The round waits for your answer.',
    cta: 'Check',
    sinceField: 'recordedAt',
  },
  {
    section: 'company-applications',
    op: `GET ${A}/company-ekubs/applications`,
    query: { status: 'SUBMITTED' },
    icon: 'user',
    one: 'person asking to join',
    many: 'people asking to join',
    todo: 'They asked to join a company-run Ekub.',
    cta: 'Decide',
    sinceField: 'submittedAt',
  },
  {
    section: 'staff-signups',
    op: `GET ${A}/staff/signups`,
    query: {},
    icon: 'user',
    one: 'staff sign-up to approve',
    many: 'staff sign-ups to approve',
    todo: 'Someone made a staff account and waits for a role.',
    cta: 'Decide',
    sinceField: 'createdAt',
  },
  {
    section: 'swaps',
    op: `GET ${A}/swaps`,
    query: { status: 'AWAITING_APPROVAL' },
    icon: 'refresh',
    one: 'turn swap to approve',
    many: 'turn swaps to approve',
    todo: 'Two members agreed to swap turns.',
    cta: 'Decide',
    sinceField: 'createdAt',
  },
  {
    section: 'groups',
    op: `GET ${A}/groups`,
    query: { status: 'PENDING_REVIEW' },
    icon: 'circle',
    one: 'Ekub to approve',
    many: 'Ekubs to approve',
    todo: 'A public Ekub opens only after you read it.',
    cta: 'Read',
    sinceField: 'createdAt',
  },
  {
    section: 'payouts',
    op: `GET ${A}/payouts`,
    query: { status: 'PENDING_APPROVAL' },
    icon: 'wallet',
    one: 'payout to approve',
    many: 'payouts to approve',
    todo: 'The pot is sent after you agree.',
    cta: 'Approve',
    sinceField: 'createdAt',
  },
  {
    section: 'refunds',
    op: `GET ${A}/refunds`,
    query: { status: 'REQUESTED' },
    icon: 'refresh',
    one: 'refund to approve',
    many: 'refunds to approve',
    todo: 'A colleague asked to give money back.',
    cta: 'Approve',
    sinceField: 'createdAt',
  },
  {
    section: 'approvals',
    op: `GET ${A}/approval-requests`,
    query: { status: 'PENDING', scope: 'TO_DECIDE' },
    needs: 'approvals:decide',
    icon: 'checkCircle',
    one: 'change to decide',
    many: 'changes to decide',
    todo: 'An important change needs a second person.',
    cta: 'Decide',
    sinceField: 'createdAt',
  },
];

/**
 * The query a queue is counted with: its filter, plus a page size only where the API pages the
 * list. A list that does not page (turn swaps) refuses parameters it does not know.
 */
export const queueQuery = (q: Queue, paginated: boolean): Record<string, string | number> =>
  paginated ? { ...q.query, limit: 50 } : { ...q.query };

export const queueHref = (q: Queue) => `/${q.section}?${new URLSearchParams(q.query).toString()}`;
