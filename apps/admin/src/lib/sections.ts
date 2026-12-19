import { humanizeCode } from '@digital-ekub/web-kit/format';

/**
 * The portal's navigation. Each section points at operations in the generated registry; actions
 * on a record are discovered from the registry (detailOperations), so new API actions appear
 * without UI changes. Only sections whose read operation the staff member may call are shown.
 */
export type SectionKind = 'list' | 'query' | 'lookup' | 'actions';

export interface Section {
  key: string;
  title: string;
  group: 'People' | 'Ekub' | 'Money' | 'Platform';
  kind: SectionKind;
  /** GET operation that lists records (list) or returns the page's data (query). */
  read?: string;
  /** GET operation for one record; rows link to /<key>/<id>. */
  detail?: string;
  /** Preferred table columns, in order (others are added automatically when these are absent). */
  columns?: string[];
  /** Operations offered at the top of the page (create, run, export). */
  pageActions?: string[];
  /** Per-row operations for lists without a detail page; path params come from the row. */
  rowActions?: string[];
  /**
   * Operations shown on the detail page that live under another path. `sameId`: the record id
   * fills `{id}`; otherwise the id is typed in (e.g. a round of the group).
   */
  extraActions?: Array<{ op: string; sameId: boolean }>;
  /** Field that identifies a row in path params (default `id`). */
  rowKey?: string;
  /** Prefill action form fields from the row: field → row property. */
  prefill?: Record<string, string>;
  /** Re-fetch the detail every few seconds while this field has one of these values. */
  pollWhile?: { field: string; values: string[] };
  description?: string;
  /** Detail page: actions in workflow order, by the last segment of their path. */
  actionOrder?: string[];
  /** Detail page: a readable title from the record (the id is shown beneath it). */
  heading?: (record: Record<string, unknown>) => string | null;
  /**
   * Detail page: one "View" per item of a list field, calling a GET that returns a short-lived
   * `{ url }` for that item (e.g. a KYC document), with the item's id in `param`.
   */
  itemViews?: { field: string; op: string; param: string; label: string };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const A = '/api/v1/admin';

export const SECTIONS: Section[] = [
  // ---------------------------------------------------------------- people
  {
    key: 'users',
    title: 'Users',
    group: 'People',
    kind: 'list',
    read: `GET ${A}/users`,
    detail: `GET ${A}/users/{id}`,
    heading: (r) => str(r.displayName) || str(r.phoneMasked) || null,
    columns: ['displayName', 'phoneMasked', 'emailMasked', 'kind', 'status', 'kycLevel', 'createdAt'],
  },
  {
    key: 'kyc',
    title: 'KYC queue',
    group: 'People',
    kind: 'list',
    read: `GET ${A}/kyc/queue`,
    detail: `GET ${A}/kyc/{id}`,
    columns: ['targetLevel', 'status', 'documentTypes', 'openRiskEvents', 'submittedAt', 'claimedById'],
    // A reviewer claims first, then decides.
    actionOrder: ['claim', 'approve', 'reject', 'request-info'],
    heading: (r) => {
      const a = (r.applicant ?? {}) as Record<string, unknown>;
      const name = [str(a.givenName), str(a.fatherName)].filter(Boolean).join(' ');
      const level = humanizeCode(str(r.targetLevel));
      return [level, name].filter(Boolean).join(' · ') || null;
    },
    itemViews: {
      field: 'documents',
      op: `GET ${A}/kyc/{id}/documents/{docId}/view-url`,
      param: 'docId',
      label: 'type',
    },
  },
  // ---------------------------------------------------------------- ekub
  {
    key: 'groups',
    title: 'Groups',
    group: 'Ekub',
    kind: 'list',
    read: `GET ${A}/groups`,
    detail: `GET ${A}/groups/{id}`,
    heading: (r) => str(r.name) || null,
    columns: [
      'referenceCode',
      'name',
      'status',
      'visibility',
      'operatingMode',
      'verificationStatus',
      'memberCount',
    ],
    extraActions: [
      { op: `POST ${A}/rounds/{id}/suspend`, sameId: false },
      { op: `POST ${A}/rounds/{id}/resume`, sameId: false },
    ],
  },
  {
    key: 'disputes',
    title: 'Disputes',
    group: 'Ekub',
    kind: 'list',
    read: `GET ${A}/disputes`,
    detail: `GET ${A}/disputes/{id}`,
    heading: (r) => [str(r.referenceCode), humanizeCode(str(r.category))].filter(Boolean).join(' · ') || null,
    columns: [
      'referenceCode',
      'category',
      'status',
      'priority',
      'escalationLevel',
      'blocksPayout',
      'slaDueAt',
    ],
  },
  {
    key: 'risk',
    title: 'Risk & holds',
    group: 'Ekub',
    kind: 'list',
    read: `GET ${A}/risk-events`,
    detail: `GET ${A}/risk-events/{id}`,
    columns: ['type', 'severity', 'status', 'holdActive', 'subjectUserId', 'groupId', 'createdAt'],
    pageActions: [`POST ${A}/risk-events`],
  },
  // ---------------------------------------------------------------- money
  {
    key: 'approvals',
    title: 'Approvals',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/approval-requests`,
    detail: `GET ${A}/approval-requests/{id}`,
    columns: ['type', 'status', 'targetType', 'targetId', 'reason', 'requestedById', 'expiresAt'],
  },
  {
    key: 'transactions',
    title: 'Payments',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/transactions`,
    detail: `GET ${A}/transactions/{id}`,
    columns: ['reference', 'purpose', 'status', 'amount', 'provider', 'createdAt'],
    extraActions: [{ op: `POST ${A}/payments/{id}/resolve`, sameId: true }],
  },
  {
    key: 'payouts',
    title: 'Payouts',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/payouts`,
    detail: `GET ${A}/payouts/{id}`,
    columns: ['status', 'amount', 'groupId', 'roundNumber', 'requiredApprovals', 'createdAt'],
  },
  {
    key: 'refunds',
    title: 'Refunds',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/refunds`,
    detail: `GET ${A}/refunds/{id}`,
    columns: ['status', 'amount', 'reasonCode', 'originalPaymentId', 'disputeId', 'createdAt'],
    pageActions: [`POST ${A}/refunds`],
  },
  {
    key: 'reconciliation',
    title: 'Reconciliation',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/reconciliation/records`,
    columns: ['result', 'resolution', 'providerReference', 'internalAmount', 'providerAmount', 'createdAt'],
    rowActions: [`POST ${A}/reconciliation/records/{id}/resolve`],
  },
  {
    key: 'recon-runs',
    title: 'Recon runs',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/reconciliation/runs`,
    columns: ['status', 'providerId', 'periodStart', 'periodEnd', 'totals', 'startedAt', 'finishedAt'],
    pageActions: [`POST ${A}/reconciliation/runs`],
  },
  {
    key: 'ledger',
    title: 'Ledger accounts',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/ledger/accounts`,
    columns: ['code', 'book', 'type', 'normalBalance', 'balance'],
    pageActions: [`POST ${A}/ledger/adjustments`, `POST ${A}/ledger/integrity-check`],
  },
  {
    key: 'trial-balance',
    title: 'Trial balance',
    group: 'Money',
    kind: 'query',
    read: `GET ${A}/ledger/trial-balance`,
  },
  {
    key: 'journal',
    title: 'Journal lookup',
    group: 'Money',
    kind: 'lookup',
    detail: `GET ${A}/ledger/transactions/{id}`,
    description: 'Open a ledger transaction by id (ids appear on payments, payouts and refunds).',
  },
  {
    key: 'fees',
    title: 'Fee schedules',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/fee-schedules`,
    columns: ['code', 'version', 'status', 'kind', 'effectiveFrom', 'createdAt'],
    pageActions: [`POST ${A}/fee-schedules`],
    rowActions: [`POST ${A}/fee-schedules/{id}/submit`],
  },
  {
    key: 'plans',
    title: 'Plans',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/plans`,
    columns: ['code', 'version', 'name', 'tier', 'billingInterval', 'price', 'isActive'],
    pageActions: [`POST ${A}/plans`],
  },
  {
    key: 'subscriptions',
    title: 'Subscriptions',
    group: 'Money',
    kind: 'list',
    read: `GET ${A}/subscriptions`,
    columns: ['userId', 'plan', 'status', 'currentPeriodStart', 'currentPeriodEnd', 'cancelAtPeriodEnd'],
  },
  // ---------------------------------------------------------------- platform
  {
    key: 'alerts',
    title: 'Alerts',
    group: 'Platform',
    kind: 'list',
    read: `GET ${A}/operations/alerts`,
    columns: ['kind', 'severity', 'status', 'source', 'message', 'occurrences', 'lastSeenAt'],
    rowActions: [`POST ${A}/operations/alerts/{id}/acknowledge`, `POST ${A}/operations/alerts/{id}/resolve`],
    pageActions: [`POST ${A}/operations/monitor/run`, `POST ${A}/operations/fire-drill`],
  },
  {
    key: 'dead-letters',
    title: 'Dead letters',
    group: 'Platform',
    kind: 'list',
    read: `GET ${A}/operations/dead-letters`,
    detail: `GET ${A}/operations/dead-letters/{id}`,
    columns: ['queue', 'jobName', 'status', 'financial', 'failedReason', 'attemptsMade', 'createdAt'],
  },
  {
    key: 'queues',
    title: 'Queues',
    group: 'Platform',
    kind: 'query',
    read: `GET ${A}/operations/queues`,
  },
  {
    key: 'config',
    title: 'Configuration',
    group: 'Platform',
    kind: 'list',
    read: `GET ${A}/config`,
    columns: ['key', 'value', 'sensitive', 'version', 'isDefault', 'updatedAt'],
    rowKey: 'key',
    rowActions: [`PUT ${A}/config/{key}`],
    prefill: { value: 'value', expectedVersion: 'version' },
  },
  {
    key: 'audit',
    title: 'Audit log',
    group: 'Platform',
    kind: 'list',
    read: `GET ${A}/audit-logs`,
    columns: ['occurredAt', 'actorType', 'actorId', 'action', 'resourceType', 'resourceId', 'outcome'],
  },
  {
    key: 'audit-chain',
    title: 'Audit chain',
    group: 'Platform',
    kind: 'query',
    read: `GET ${A}/audit/chain-status`,
  },
  {
    key: 'reports',
    title: 'Reports',
    group: 'Platform',
    kind: 'lookup',
    detail: `GET ${A}/reports/{id}`,
    pageActions: [`POST ${A}/reports`],
    pollWhile: { field: 'status', values: ['QUEUED', 'RUNNING'] },
    description: 'CSV exports run in the background; the download link lasts 60 seconds and is audited.',
  },
];

export function section(key: string): Section | undefined {
  return SECTIONS.find((s) => s.key === key);
}

/** Id-like fields that link to another section's detail page. */
export const ID_LINKS: Record<string, string> = {
  userId: 'users',
  subjectUserId: 'users',
  raisedById: 'users',
  respondentId: 'users',
  assigneeId: 'users',
  organizerId: 'users',
  requestedById: 'users',
  payerUserId: 'users',
  groupId: 'groups',
  disputeId: 'disputes',
  paymentId: 'transactions',
  paymentTransactionId: 'transactions',
  originalPaymentId: 'transactions',
  refundId: 'refunds',
  approvalRequestId: 'approvals',
  ledgerTransactionId: 'journal',
  journalTransactionId: 'journal',
  deadLetterId: 'dead-letters',
};
