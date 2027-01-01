import { humanizeCode } from '@digital-ekub/web-kit/format';
import type { IconName } from '@digital-ekub/web-kit/ui';
import { CODES } from './words';

/**
 * The portal's pages. Each section points at operations in the generated registry; actions
 * on a record are discovered from the registry (detailOperations), so new API actions appear
 * without UI changes. Only sections whose read operation the staff member may call are shown.
 */
export type SectionKind = 'list' | 'query' | 'lookup' | 'actions';

/** `Main` is always in the menu; the other groups open with "More tools". */
export type SectionGroup = 'Main' | 'Safety' | 'Bookkeeping' | 'System';

/** A ready-made filter, shown as a button above the list. */
export interface QuickFilter {
  label: string;
  query: Record<string, string>;
}

export interface Section {
  key: string;
  title: string;
  group: SectionGroup;
  icon: IconName;
  kind: SectionKind;
  /** One line under the title: what this page is for. */
  description: string;
  /** GET operation that lists records (list) or returns the page's data (query). */
  read?: string;
  /** GET operation for one record; rows link to /<key>/<id>. */
  detail?: string;
  /** Preferred table columns, in order (others are added automatically when these are absent). */
  columns?: string[];
  /** Columns whose value sits deeper in the row: column → path, e.g. `applicant.phoneMasked`. */
  nested?: Record<string, string>;
  /** This page's own words for column names and codes. */
  labels?: Record<string, string>;
  codes?: Record<string, string>;
  /** Columns shown as time passed ("3 days ago"). */
  ages?: string[];
  /** The most used filters; every other one is behind "More filters". */
  quick?: QuickFilter[];
  /** The filter offered as a search box. */
  search?: { param: string; placeholder: string };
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
  /** Actions in workflow order, by the last segment of their path. */
  actionOrder?: string[];
  /**
   * When an action works, by the last segment of its path. An action that would be refused is not
   * offered; one that is not listed here always is.
   */
  when?: Record<string, (record: Record<string, unknown>) => boolean>;
  /** Detail page: a readable title from the record (its number is shown beneath it). */
  heading?: (record: Record<string, unknown>) => string | null;
  /** Detail page: the amount shown large at the top. */
  hero?: string;
  /**
   * Detail page: one "View" per item of a list field, calling a GET that returns a short-lived
   * `{ url }` for that item (e.g. an ID photo), with the item's id in `param`.
   */
  itemViews?: { field: string; op: string; param: string; label: string };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const words = (v: unknown): string => CODES[str(v)] ?? humanizeCode(str(v));
const status = (label: string, value: string): QuickFilter => ({ label, query: { status: value } });

const is =
  (...statuses: string[]) =>
  (r: Record<string, unknown>) =>
    statuses.includes(str(r.status));

const openDispute = is('OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED');
const openRefund = is('REQUESTED', 'UNDER_REVIEW');

const A = '/api/v1/admin';

export const SECTIONS: Section[] = [
  // ---------------------------------------------------------------- every day
  {
    key: 'kyc',
    title: 'ID checks',
    icon: 'shield',
    group: 'Main',
    kind: 'list',
    description: 'People who sent their ID and wait for your answer. The longest wait is first.',
    read: `GET ${A}/kyc/queue`,
    detail: `GET ${A}/kyc/{id}`,
    nested: { phoneMasked: 'applicant.phoneMasked' },
    columns: ['phoneMasked', 'targetLevel', 'documentTypes', 'openRiskEvents', 'submittedAt', 'status'],
    labels: {
      targetLevel: 'Asks for',
      documentTypes: 'Sent',
      openRiskEvents: 'Warnings',
      submittedAt: 'Waiting for',
    },
    codes: { SUBMITTED: 'Waiting', IN_REVIEW: 'Being checked', INFO_REQUESTED: 'Asked for more' },
    ages: ['submittedAt'],
    quick: [status('Waiting', 'SUBMITTED'), status('Being checked', 'IN_REVIEW')],
    // A reviewer claims first, then decides.
    actionOrder: ['claim', 'approve', 'request-info', 'reject'],
    when: {
      claim: is('SUBMITTED'),
      approve: is('IN_REVIEW'),
      reject: is('IN_REVIEW'),
      'request-info': is('IN_REVIEW'),
    },
    heading: (r) => {
      const a = (r.applicant ?? {}) as Record<string, unknown>;
      return [str(a.givenName), str(a.fatherName)].filter(Boolean).join(' ') || str(a.phoneMasked) || null;
    },
    itemViews: {
      field: 'documents',
      op: `GET ${A}/kyc/{id}/documents/{docId}/view-url`,
      param: 'docId',
      label: 'type',
    },
  },
  {
    key: 'users',
    title: 'People',
    icon: 'users',
    group: 'Main',
    kind: 'list',
    description: 'Everyone with an account. Search with the whole phone number.',
    read: `GET ${A}/users`,
    detail: `GET ${A}/users/{id}`,
    heading: (r) => str(r.displayName) || str(r.phoneMasked) || str(r.emailMasked) || null,
    columns: ['displayName', 'phoneMasked', 'kycLevel', 'createdAt', 'status'],
    labels: { createdAt: 'Joined' },
    search: { param: 'phone', placeholder: 'Phone number, such as 0911 234 567' },
    quick: [
      { label: 'Customers', query: { kind: 'CUSTOMER' } },
      { label: 'Staff', query: { kind: 'STAFF' } },
      status('Suspended', 'SUSPENDED'),
    ],
    actionOrder: ['reinstate', 'suspend', 'roles'],
    when: { suspend: is('ACTIVE', 'LOCKED'), reinstate: is('SUSPENDED') },
  },
  {
    key: 'staff-signups',
    title: 'Staff sign-ups',
    icon: 'user',
    group: 'Main',
    kind: 'list',
    description:
      'People who made a staff account themselves. They cannot sign in or see anything until you approve them with a role.',
    read: `GET ${A}/staff/signups`,
    columns: ['email', 'createdAt'],
    labels: { email: 'Work email', createdAt: 'Signed up' },
    ages: ['createdAt'],
    rowActions: [`POST ${A}/staff/signups/{id}/approve`, `POST ${A}/staff/signups/{id}/reject`],
  },
  {
    key: 'staff-invitations',
    title: 'Staff invitations',
    icon: 'send',
    group: 'Main',
    kind: 'list',
    description:
      'Add a staff member with a one-time link. They choose their own password and authenticator; the link works for 48 hours.',
    read: `GET ${A}/staff/invitations`,
    columns: ['email', 'roleName', 'createdAt', 'expiresAt', 'status'],
    labels: { email: 'Work email', roleName: 'Role', createdAt: 'Sent', expiresAt: 'Link works until' },
    codes: { PENDING: 'Not used yet', USED: 'Account made', REVOKED: 'Cancelled', EXPIRED: 'Expired' },
    ages: ['createdAt'],
    pageActions: [`POST ${A}/staff/invitations`],
    rowActions: [`POST ${A}/staff/invitations/{id}/revoke`],
    when: { revoke: is('PENDING') },
  },
  {
    key: 'groups',
    title: 'Ekubs',
    icon: 'circle',
    group: 'Main',
    kind: 'list',
    description: 'Every Ekub on the platform.',
    read: `GET ${A}/groups`,
    detail: `GET ${A}/groups/{id}`,
    heading: (r) => str(r.name) || null,
    columns: ['name', 'referenceCode', 'contribution', 'memberCount', 'verificationStatus', 'status'],
    labels: { name: 'Ekub' },
    search: { param: 'q', placeholder: 'Name or code of the Ekub' },
    quick: [
      status('To approve', 'PENDING_REVIEW'),
      status('Joining', 'RECRUITING'),
      status('Active', 'ACTIVE'),
      status('Suspended', 'SUSPENDED'),
      status('Finished', 'COMPLETED'),
    ],
    actionOrder: ['verify', 'resume', 'suspend', 'revoke-verification'],
    when: {
      verify: is('PENDING_REVIEW'),
      suspend: is('ACTIVE'),
      resume: is('SUSPENDED'),
      // Company-run Ekubs only: listed by a second admin, then started once full.
      publish: (r) => r.managedByPlatform === true && r.status === 'DRAFT',
      activate: (r) => r.managedByPlatform === true && (r.status === 'RECRUITING' || r.status === 'READY'),
      applications: (r) => r.managedByPlatform === true,
      'revoke-verification': (r) => r.status === 'PENDING_REVIEW' || r.verificationStatus === 'VERIFIED',
    },
    pageActions: [`POST ${A}/company-ekubs`],
    // Every member signs the agreement with their verified ID; staff download the signed copies.
    itemViews: {
      field: 'signatures',
      op: `GET ${A}/groups/{id}/signatures/{signatureId}/document-url`,
      param: 'signatureId',
      label: 'signerName',
    },
    extraActions: [
      { op: `POST ${A}/company-ekubs/{id}/publish`, sameId: true },
      { op: `POST ${A}/company-ekubs/{id}/activate`, sameId: true },
      { op: `GET ${A}/company-ekubs/{id}/applications`, sameId: true },
      { op: `POST ${A}/rounds/{id}/suspend`, sameId: false },
      { op: `POST ${A}/rounds/{id}/resume`, sameId: false },
    ],
  },
  {
    key: 'disputes',
    title: 'Disputes',
    icon: 'scale',
    group: 'Main',
    kind: 'list',
    description: 'Problems people reported. Answer the late ones first.',
    read: `GET ${A}/disputes`,
    detail: `GET ${A}/disputes/{id}`,
    heading: (r) => words(r.category) || str(r.referenceCode) || null,
    columns: ['category', 'referenceCode', 'priority', 'blocksPayout', 'slaDueAt', 'status'],
    labels: { category: 'Problem' },
    quick: [
      { label: 'Late', query: { overdue: 'true' } },
      status('New', 'OPEN'),
      status('Escalated', 'ESCALATED'),
      status('Solved', 'RESOLVED'),
    ],
    actionOrder: ['assign', 'notes', 'resolve', 'block-payout', 'escalate'],
    when: {
      assign: openDispute,
      notes: openDispute,
      resolve: openDispute,
      'block-payout': openDispute,
      escalate: openDispute,
    },
    itemViews: {
      field: 'evidence',
      op: `GET ${A}/disputes/{id}/evidence/{evidenceId}/view-url`,
      param: 'evidenceId',
      label: 'description',
    },
  },
  {
    key: 'transactions',
    title: 'Payments',
    icon: 'coins',
    group: 'Main',
    kind: 'list',
    description: 'Money that came in or went out through the payment providers.',
    read: `GET ${A}/transactions`,
    detail: `GET ${A}/transactions/{id}`,
    heading: (r) => words(r.purpose) || str(r.reference) || null,
    hero: 'amount',
    columns: ['reference', 'purpose', 'provider', 'amount', 'createdAt', 'status'],
    labels: { purpose: 'For', provider: 'Through', createdAt: 'When' },
    search: { param: 'reference', placeholder: 'Payment reference' },
    quick: [
      status('Waiting', 'PENDING_PROVIDER'),
      status('Needs a look', 'NEEDS_REVIEW'),
      status('Paid', 'SUCCEEDED'),
      status('Failed', 'FAILED'),
    ],
    extraActions: [{ op: `POST ${A}/payments/{id}/resolve`, sameId: true }],
  },
  {
    key: 'payouts',
    title: 'Payouts',
    icon: 'wallet',
    group: 'Main',
    kind: 'list',
    description: 'Pots on their way to the member whose turn it is.',
    read: `GET ${A}/payouts`,
    detail: `GET ${A}/payouts/{id}`,
    heading: (r) => {
      const who = str((r.recipient as Record<string, unknown> | null)?.displayName);
      return who ? `${who}, round ${String(r.roundNumber)}` : null;
    },
    hero: 'amount',
    nested: { receiver: 'recipient.displayName' },
    columns: ['receiver', 'roundNumber', 'amount', 'groupId', 'createdAt', 'status'],
    labels: { receiver: 'Goes to', createdAt: 'Asked' },
    ages: ['createdAt'],
    quick: [
      status('To approve', 'PENDING_APPROVAL'),
      status('On the way', 'EXECUTING'),
      status('Failed', 'FAILED'),
      status('Done', 'COMPLETED'),
    ],
    actionOrder: ['approve', 'retry', 'reject'],
    when: { approve: is('PENDING_APPROVAL'), reject: is('PENDING_APPROVAL'), retry: is('FAILED') },
  },
  {
    key: 'manual-payments',
    title: 'Transfers to check',
    icon: 'receipt',
    group: 'Main',
    kind: 'list',
    description:
      'Customers who paid us by Telebirr or bank and sent the transaction ID. Find it in our account, then approve.',
    read: `GET ${A}/manual-payments`,
    nested: { payerName: 'payer.name' },
    columns: [
      'payerName',
      'purpose',
      'amount',
      'providerCode',
      'externalReference',
      'riskFlags',
      'createdAt',
      'status',
    ],
    labels: {
      payerName: 'Paid by',
      purpose: 'For',
      providerCode: 'Through',
      externalReference: 'Transaction ID',
      riskFlags: 'Warnings',
      createdAt: 'Sent',
    },
    codes: { PENDING: 'To check', APPROVED: 'Approved', REJECTED: 'Rejected' },
    ages: ['createdAt'],
    quick: [status('To check', 'PENDING'), status('Approved', 'APPROVED'), status('Rejected', 'REJECTED')],
    rowActions: [`POST ${A}/manual-payments/{id}/decision`, `GET ${A}/manual-payments/{id}/evidence-url`],
    when: {
      decision: is('PENDING'),
      'evidence-url': (r) => r.hasEvidence === true,
    },
  },
  {
    key: 'deposits',
    title: 'Company Ekub payments',
    icon: 'coins',
    group: 'Main',
    kind: 'list',
    description:
      'Members of company-run Ekubs who paid into our account. Check the transfer arrived, then approve.',
    read: `GET ${A}/deposits`,
    nested: { payerName: 'payer.name', ekub: 'group.name' },
    columns: [
      'payerName',
      'ekub',
      'roundNumber',
      'amount',
      'providerCode',
      'externalReference',
      'riskFlags',
      'recordedAt',
      'status',
    ],
    labels: {
      payerName: 'Paid by',
      ekub: 'Ekub',
      roundNumber: 'Round',
      providerCode: 'Through',
      externalReference: 'Transaction ID',
      riskFlags: 'Warnings',
      recordedAt: 'Sent',
    },
    codes: { PENDING_ATTESTATION: 'To check', CONFIRMED: 'Approved', REJECTED: 'Rejected' },
    ages: ['recordedAt'],
    quick: [status('To check', 'PENDING'), status('Approved', 'APPROVED'), status('Rejected', 'REJECTED')],
    rowActions: [`POST ${A}/deposits/{id}/decision`, `GET ${A}/deposits/{id}/evidence-url`],
    when: {
      decision: is('PENDING_ATTESTATION'),
      'evidence-url': (r) => r.hasEvidence === true,
    },
  },
  {
    key: 'money-payments',
    title: 'Money record: member payments',
    icon: 'receipt',
    group: 'Main',
    kind: 'list',
    description:
      'Every member payment in every Ekub and mode (to the organizer, to our account, or straight to the round’s receiver). Filter by Ekub, member, day and status to check an “I paid”.',
    read: `GET ${A}/money-record/payments`,
    nested: { confirmedByName: 'confirmedBy.displayName', confirmedByRole: 'confirmedBy.role' },
    columns: [
      'ekub',
      'roundNumber',
      'payer',
      'payerPhone',
      'amount',
      'paidAt',
      'providerCode',
      'externalReference',
      'status',
      'confirmedByName',
      'confirmedByRole',
      'confirmedAt',
    ],
    labels: {
      ekub: 'Ekub',
      roundNumber: 'Round',
      payer: 'Paid by',
      payerPhone: 'Phone',
      paidAt: 'Paid on',
      providerCode: 'Through',
      externalReference: 'Transaction ID',
      confirmedByName: 'Confirmed by',
      confirmedByRole: 'As',
      confirmedAt: 'Confirmed on',
      member: 'Member name or phone',
      from: 'From',
      to: 'Until',
    },
    codes: {
      PENDING: 'Being checked',
      CONFIRMED: 'Confirmed',
      REJECTED: 'Rejected',
      REVERSED: 'Reversed',
      OWN_SHARE: 'Own share',
      PROVIDER: 'Paid in the app',
      PLATFORM: 'Digital Ekub staff',
    },
    search: { param: 'ekub', placeholder: 'Ekub name' },
    quick: [
      status('Being checked', 'PENDING'),
      status('Confirmed', 'CONFIRMED'),
      status('Rejected', 'REJECTED'),
    ],
    rowActions: [`GET ${A}/money-record/payments/{id}/evidence-url`],
    when: { 'evidence-url': (r) => r.hasEvidence === true },
  },
  {
    key: 'money-payouts',
    title: 'Money record: pot payouts',
    icon: 'wallet',
    group: 'Main',
    kind: 'list',
    description:
      'Every pot handed to a round’s receiver, kept apart from members’ payments: who sent it, the transaction ID or screenshot, and the receiver’s confirmation.',
    read: `GET ${A}/money-record/payouts`,
    columns: [
      'ekub',
      'roundNumber',
      'receiver',
      'amount',
      'status',
      'sentAt',
      'providerCode',
      'externalReference',
      'receiverConfirmedAt',
    ],
    labels: {
      ekub: 'Ekub',
      roundNumber: 'Round',
      receiver: 'Goes to',
      sentAt: 'Sent on',
      providerCode: 'Through',
      externalReference: 'Transaction ID',
      receiverConfirmedAt: 'Receiver confirmed',
      member: 'Receiver name or phone',
      from: 'From',
      to: 'Until',
    },
    codes: {
      WAITING: 'Not sent yet',
      SENT: 'Sent, waiting for the receiver',
      CONFIRMED: 'Received',
      REJECTED: 'Refused',
      FAILED: 'Failed',
    },
    search: { param: 'ekub', placeholder: 'Ekub name' },
    quick: [status('Not sent yet', 'WAITING'), status('Sent', 'SENT'), status('Received', 'CONFIRMED')],
    rowActions: [`GET ${A}/money-record/payouts/{id}/evidence-url`],
    when: { 'evidence-url': (r) => r.hasEvidence === true },
  },
  {
    key: 'company-applications',
    title: 'Asking to join',
    icon: 'user',
    group: 'Main',
    kind: 'list',
    description:
      'People who asked to join a company-run Ekub. Look at their ID check and history, then decide.',
    read: `GET ${A}/company-ekubs/applications`,
    nested: { applicantName: 'applicant.displayName', idCheck: 'applicant.kycLevel' },
    columns: ['applicantName', 'idCheck', 'groupName', 'waitlistPosition', 'submittedAt', 'status'],
    labels: {
      applicantName: 'Name',
      idCheck: 'ID check',
      groupName: 'Ekub',
      waitlistPosition: 'Place on the waiting list',
      submittedAt: 'Waiting for',
    },
    codes: { SUBMITTED: 'New', UNDER_REVIEW: 'Being checked', WAITLISTED: 'Waiting list' },
    ages: ['submittedAt'],
    quick: [
      status('New', 'SUBMITTED'),
      status('Waiting list', 'WAITLISTED'),
      status('Approved', 'APPROVED'),
      status('Rejected', 'REJECTED'),
    ],
    rowActions: [
      `POST ${A}/company-ekubs/applications/{applicationId}/approve`,
      `POST ${A}/company-ekubs/applications/{applicationId}/reject`,
    ],
    when: {
      approve: is('SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'),
      reject: is('SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'),
    },
  },
  {
    key: 'company-payouts',
    title: 'Company Ekub payouts',
    icon: 'send',
    group: 'Main',
    kind: 'list',
    description:
      'Rounds of company-run Ekubs whose pot we send ourselves. Look first, then start the payout. Large ones need a second person.',
    read: `GET ${A}/company-payouts`,
    rowKey: 'roundId',
    nested: { ekub: 'group.name', receiver: 'recipient.displayName' },
    columns: [
      'ekub',
      'roundNumber',
      'receiver',
      'scheduledPayoutAt',
      'unpaidMembers',
      'stage',
      'payoutRequestId',
    ],
    labels: {
      ekub: 'Ekub',
      roundNumber: 'Round',
      receiver: 'Goes to',
      scheduledPayoutAt: 'Due on',
      unpaidMembers: 'Not paid yet',
      stage: 'Now',
      payoutRequestId: 'Payout',
    },
    codes: {
      COLLECTING: 'Still collecting',
      READY: 'Ready to start',
      AWAITING_SECOND_APPROVAL: 'Needs a second person',
      READY_TO_SEND: 'Send the money',
      AWAITING_RECIPIENT: 'Waiting for the receiver',
    },
    rowActions: [
      `GET ${A}/company-payouts/rounds/{roundId}/preview`,
      `POST ${A}/company-payouts/rounds/{roundId}`,
    ],
    when: { '{roundId}': (r) => r.stage === 'READY' },
  },
  {
    key: 'swaps',
    title: 'Turn swaps',
    icon: 'refresh',
    group: 'Main',
    kind: 'list',
    description:
      'Two members of a company-run Ekub who agreed to swap turns. They swap only when you approve.',
    read: `GET ${A}/swaps`,
    nested: {
      asking: 'requester.displayName',
      askingTurn: 'requester.position',
      other: 'counterpart.displayName',
      otherTurn: 'counterpart.position',
    },
    columns: ['asking', 'askingTurn', 'other', 'otherTurn', 'groupId', 'expiresAt', 'status'],
    labels: {
      asking: 'Asked by',
      askingTurn: 'Their turn',
      other: 'Swaps with',
      otherTurn: 'Other turn',
      expiresAt: 'Decide before',
    },
    codes: { AWAITING_MEMBER: 'Waiting for the member', AWAITING_APPROVAL: 'To approve' },
    quick: [
      status('To approve', 'AWAITING_APPROVAL'),
      status('Approved', 'APPROVED'),
      status('Rejected', 'REJECTED'),
    ],
    rowActions: [`POST ${A}/swaps/{id}/decision`],
    when: { decision: is('AWAITING_APPROVAL') },
  },
  {
    key: 'refunds',
    title: 'Refunds',
    icon: 'refresh',
    group: 'Main',
    kind: 'list',
    description: 'Money to give back to someone who paid.',
    read: `GET ${A}/refunds`,
    detail: `GET ${A}/refunds/{id}`,
    heading: (r) => words(r.reasonCode) || null,
    hero: 'amount',
    columns: ['reasonCode', 'amount', 'originalPaymentId', 'disputeId', 'createdAt', 'status'],
    labels: { reasonCode: 'Why', createdAt: 'Asked' },
    ages: ['createdAt'],
    quick: [status('To approve', 'REQUESTED'), status('Done', 'COMPLETED'), status('Failed', 'FAILED')],
    pageActions: [`POST ${A}/refunds`],
    when: { approve: openRefund, reject: openRefund },
  },
  {
    key: 'approvals',
    title: 'Second approvals',
    icon: 'checkCircle',
    group: 'Main',
    kind: 'list',
    description:
      'Important changes a colleague asked for. They happen only when a second person agrees. You see the ones you may decide and the ones you asked for.',
    read: `GET ${A}/approval-requests`,
    detail: `GET ${A}/approval-requests/{id}`,
    heading: (r) => words(r.type) || null,
    columns: ['type', 'reason', 'whoDecides', 'expiresAt', 'status'],
    labels: { type: 'Change', reason: 'Why', whoDecides: 'Who decides', expiresAt: 'Decide before' },
    quick: [
      { label: 'Waiting on me', query: { status: 'PENDING', scope: 'TO_DECIDE' } },
      { label: 'Asked by me', query: { scope: 'ASKED_BY_ME' } },
      status('Waiting', 'PENDING'),
      status('Done', 'EXECUTED'),
      status('Rejected', 'REJECTED'),
    ],
    when: { decide: (r) => r.youCanDecide === true },
  },
  // ---------------------------------------------------------------- safety
  {
    key: 'risk',
    title: 'Warnings and holds',
    icon: 'flag',
    group: 'Safety',
    kind: 'list',
    description: 'Signs of fraud or trouble. A hold stops payouts until someone looks at it.',
    read: `GET ${A}/risk-events`,
    detail: `GET ${A}/risk-events/{id}`,
    heading: (r) => words(r.type) || null,
    columns: ['type', 'severity', 'holdActive', 'subjectUserId', 'groupId', 'createdAt', 'status'],
    labels: { type: 'Warning', severity: 'How serious', createdAt: 'When' },
    ages: ['createdAt'],
    quick: [
      { label: 'Holding payouts', query: { status: 'OPEN', blocking: 'true' } },
      status('New', 'OPEN'),
      status('Seen', 'ACKNOWLEDGED'),
    ],
    pageActions: [`POST ${A}/risk-events`],
  },
  {
    key: 'proxies',
    title: 'Helpers',
    icon: 'users',
    group: 'Safety',
    kind: 'list',
    description:
      'People who manage an account for a relative. If a member says they did not agree, end it at once.',
    read: `GET ${A}/proxies`,
    nested: { memberName: 'member.name', helperName: 'proxy.name', helperPhone: 'proxy.phoneMasked' },
    columns: ['memberName', 'helperName', 'helperPhone', 'relationship', 'createdAt', 'status'],
    labels: {
      memberName: 'Member',
      helperName: 'Helper',
      helperPhone: 'Helper phone',
      relationship: 'Relation',
      createdAt: 'Asked on',
    },
    codes: { PENDING_CONSENT: 'Waiting for the member', ACTIVE: 'Helping', REVOKED: 'Ended' },
    search: { param: 'userId', placeholder: 'Account ID of the member or the helper' },
    rowActions: [`POST ${A}/proxies/{id}/revoke`],
    when: { revoke: is('PENDING_CONSENT', 'ACTIVE') },
  },
  {
    key: 'audit',
    title: 'Activity log',
    icon: 'eye',
    group: 'Safety',
    kind: 'list',
    description: 'Who did what, and when. Nothing here can be changed or removed.',
    read: `GET ${A}/audit-logs`,
    columns: ['action', 'actorType', 'actorId', 'resourceType', 'occurredAt', 'outcome'],
    labels: {
      action: 'What happened',
      actorType: 'Who',
      actorId: 'Account',
      resourceType: 'About',
      occurredAt: 'When',
      outcome: 'Result',
    },
    quick: [
      { label: 'By staff', query: { actorType: 'STAFF' } },
      { label: 'By customers', query: { actorType: 'CUSTOMER' } },
      { label: 'By the system', query: { actorType: 'SYSTEM' } },
    ],
  },
  {
    key: 'audit-chain',
    title: 'Log check',
    icon: 'key',
    group: 'Safety',
    kind: 'query',
    description:
      'Shows whether anyone changed the activity log. If it is not valid, treat it as an incident.',
    read: `GET ${A}/audit/chain-status`,
  },
  // ---------------------------------------------------------------- bookkeeping
  {
    key: 'reports',
    title: 'Reports',
    icon: 'file',
    group: 'Bookkeeping',
    kind: 'lookup',
    description:
      'Spreadsheet files (CSV), made in the background. The download link works for 60 seconds and is recorded.',
    detail: `GET ${A}/reports/{id}`,
    pageActions: [`POST ${A}/reports`],
    pollWhile: { field: 'status', values: ['QUEUED', 'RUNNING'] },
  },
  {
    key: 'reconciliation',
    title: 'Payment matching',
    icon: 'copy',
    group: 'Bookkeeping',
    kind: 'list',
    description: 'Our records beside those of the payment providers. Look at the ones that differ.',
    read: `GET ${A}/reconciliation/records`,
    columns: ['result', 'providerReference', 'internalAmount', 'providerAmount', 'createdAt', 'resolution'],
    labels: {
      providerReference: 'Their reference',
      internalAmount: 'Our amount',
      providerAmount: 'Their amount',
      resolution: 'Answer',
    },
    quick: [
      { label: 'To solve', query: { resolution: 'UNRESOLVED' } },
      { label: 'Different amount', query: { result: 'AMOUNT_MISMATCH' } },
      { label: 'Missing here', query: { result: 'MISSING_INTERNAL' } },
      { label: 'Missing there', query: { result: 'MISSING_AT_PROVIDER' } },
    ],
    rowActions: [`POST ${A}/reconciliation/records/{id}/resolve`],
  },
  {
    key: 'recon-runs',
    title: 'Matching runs',
    icon: 'activity',
    group: 'Bookkeeping',
    kind: 'list',
    description: 'Each time our records were compared with a payment provider.',
    read: `GET ${A}/reconciliation/runs`,
    columns: ['providerId', 'periodStart', 'periodEnd', 'totals', 'finishedAt', 'status'],
    labels: { providerId: 'Provider', periodStart: 'From', periodEnd: 'To', finishedAt: 'Finished' },
    pageActions: [`POST ${A}/reconciliation/runs`],
  },
  {
    key: 'ledger',
    title: 'Account book',
    icon: 'receipt',
    group: 'Bookkeeping',
    kind: 'list',
    description: 'Every account in the books, with its balance.',
    read: `GET ${A}/ledger/accounts`,
    columns: ['code', 'book', 'type', 'normalBalance', 'balance'],
    labels: { code: 'Account', normalBalance: 'Normal side' },
    quick: [
      { label: 'Money we hold', query: { book: 'CUSTODY' } },
      { label: 'Only recorded', query: { book: 'TRACKING' } },
    ],
    pageActions: [`POST ${A}/ledger/adjustments`, `POST ${A}/ledger/integrity-check`],
  },
  {
    key: 'trial-balance',
    title: 'Trial balance',
    icon: 'scale',
    group: 'Bookkeeping',
    kind: 'query',
    description: 'Debits and credits side by side. They must be equal.',
    read: `GET ${A}/ledger/trial-balance`,
  },
  {
    key: 'journal',
    title: 'Find a book entry',
    icon: 'search',
    group: 'Bookkeeping',
    kind: 'lookup',
    description: 'Open one entry with its ID, which you find on payments, payouts and refunds.',
    detail: `GET ${A}/ledger/transactions/{id}`,
  },
  {
    key: 'fees',
    title: 'Fees',
    icon: 'coins',
    group: 'Bookkeeping',
    kind: 'list',
    description:
      'What we charge. A new fee starts only after a second person approves it. The payout service fee is the commission organizers agree to for Ekubs run through Digital Ekub’s account.',
    read: `GET ${A}/fee-schedules`,
    columns: ['code', 'version', 'kind', 'effectiveFrom', 'createdAt', 'status'],
    labels: { code: 'Fee', kind: 'Charged on', effectiveFrom: 'Starts' },
    pageActions: [`POST ${A}/fee-schedules`],
    rowActions: [`POST ${A}/fee-schedules/{id}/submit`],
  },
  {
    key: 'organizer-agreements',
    title: 'Organizer agreements',
    icon: 'file',
    group: 'Bookkeeping',
    kind: 'list',
    description:
      'Organizers who accepted the terms for running an Ekub through Digital Ekub’s account, and the commission they agreed to. The commission is the payout service fee under Fees: when a new one starts, organizers accept again before their next Ekub.',
    read: `GET ${A}/organizer-agreements`,
    columns: ['organizerName', 'basisPoints', 'locale', 'version', 'acceptedAt'],
    labels: {
      organizerName: 'Organizer',
      basisPoints: 'Commission (1% = 100)',
      locale: 'Read in',
      version: 'Terms of',
      acceptedAt: 'Accepted',
    },
  },
  {
    key: 'plans',
    title: 'Plans',
    icon: 'card',
    group: 'Bookkeeping',
    kind: 'list',
    description: 'The subscriptions organizers can buy.',
    read: `GET ${A}/plans`,
    columns: ['name', 'code', 'tier', 'billingInterval', 'price', 'isActive'],
    labels: { name: 'Plan', billingInterval: 'Paid', isActive: 'On sale' },
    pageActions: [`POST ${A}/plans`],
  },
  {
    key: 'subscriptions',
    title: 'Subscriptions',
    icon: 'star',
    group: 'Bookkeeping',
    kind: 'list',
    description: 'Organizers with a plan.',
    read: `GET ${A}/subscriptions`,
    columns: ['userId', 'plan', 'currentPeriodStart', 'currentPeriodEnd', 'cancelAtPeriodEnd', 'status'],
    labels: { currentPeriodStart: 'From', currentPeriodEnd: 'Until', cancelAtPeriodEnd: 'Will stop' },
  },
  {
    key: 'earnings',
    title: 'Earnings',
    icon: 'activity',
    group: 'Bookkeeping',
    kind: 'query',
    description: 'What the platform earned, by source: plans, fees, featured listings and company Ekubs.',
    read: `GET ${A}/earnings`,
  },
  {
    key: 'guarantee-fund',
    title: 'Guarantee fund',
    icon: 'shield',
    group: 'Bookkeeping',
    kind: 'query',
    description:
      'Money set aside from company Ekubs. It pays a round when a member does not, so the receiver still gets the whole pot.',
    read: `GET ${A}/guarantee-fund`,
    pageActions: [`POST ${A}/guarantee-covers`],
  },
  {
    key: 'company-payout',
    title: 'Find a company payout',
    icon: 'search',
    group: 'Bookkeeping',
    kind: 'lookup',
    description: 'Open one payout of a company-run Ekub, to see where it goes, mark it sent, or cancel it.',
    detail: `GET ${A}/company-payouts/{id}`,
    hero: 'amount',
    actionOrder: ['destination', 'sent', 'cancel'],
    when: { sent: is('PENDING_APPROVAL'), cancel: is('PENDING_APPROVAL') },
  },
  {
    key: 'company-accounts',
    title: 'Our receiving accounts',
    icon: 'bank',
    group: 'Bookkeeping',
    kind: 'list',
    description:
      'The Telebirr and bank accounts customers pay us into. A new one works only after a second person approves it.',
    read: `GET ${A}/company-accounts`,
    columns: ['providerCode', 'accountMasked', 'accountHolderName', 'activatedAt', 'status'],
    labels: {
      providerCode: 'Through',
      accountMasked: 'Account',
      accountHolderName: 'In the name of',
      activatedAt: 'In use since',
    },
    codes: { PENDING_APPROVAL: 'To approve', ACTIVE: 'In use', DISABLED: 'Stopped' },
    pageActions: [`POST ${A}/company-accounts`],
    rowActions: [`POST ${A}/company-accounts/{id}/disable`],
    when: { disable: is('PENDING_APPROVAL', 'ACTIVE') },
  },
  // ---------------------------------------------------------------- system
  {
    key: 'alerts',
    title: 'System alerts',
    icon: 'bell',
    group: 'System',
    kind: 'list',
    description: 'Something in the system needs a technician.',
    read: `GET ${A}/operations/alerts`,
    columns: ['message', 'severity', 'source', 'occurrences', 'lastSeenAt', 'status'],
    labels: { message: 'Alert', severity: 'How serious', occurrences: 'Times', lastSeenAt: 'Last seen' },
    ages: ['lastSeenAt'],
    quick: [status('New', 'OPEN'), status('Seen', 'ACKNOWLEDGED'), status('Solved', 'RESOLVED')],
    rowActions: [`POST ${A}/operations/alerts/{id}/acknowledge`, `POST ${A}/operations/alerts/{id}/resolve`],
    when: { acknowledge: is('OPEN'), resolve: is('OPEN', 'ACKNOWLEDGED') },
    pageActions: [`POST ${A}/operations/monitor/run`, `POST ${A}/operations/fire-drill`],
  },
  {
    key: 'dead-letters',
    title: 'Failed jobs',
    icon: 'inbox',
    group: 'System',
    kind: 'list',
    description: 'Background work that kept failing. Try it once more, or set it aside.',
    read: `GET ${A}/operations/dead-letters`,
    detail: `GET ${A}/operations/dead-letters/{id}`,
    heading: (r) => str(r.jobName) || null,
    columns: ['jobName', 'queue', 'financial', 'failedReason', 'createdAt', 'status'],
    labels: { jobName: 'Job', financial: 'About money', failedReason: 'What went wrong', createdAt: 'When' },
    ages: ['createdAt'],
    quick: [{ label: 'About money', query: { status: 'OPEN', financial: 'true' } }, status('Open', 'OPEN')],
    when: { replay: is('OPEN'), discard: is('OPEN') },
  },
  {
    key: 'queues',
    title: 'Background work',
    icon: 'activity',
    group: 'System',
    kind: 'query',
    description: 'How much background work is waiting, running and done.',
    read: `GET ${A}/operations/queues`,
  },
  {
    key: 'config',
    title: 'Settings',
    icon: 'sliders',
    group: 'System',
    kind: 'list',
    description: 'Switches and limits of the platform. A second person approves each change.',
    read: `GET ${A}/config`,
    columns: ['key', 'value', 'isDefault', 'version', 'updatedAt'],
    labels: { key: 'Setting', value: 'Now', isDefault: 'Never changed' },
    rowKey: 'key',
    rowActions: [`PUT ${A}/config/{key}`],
    prefill: { value: 'value', expectedVersion: 'version' },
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
  reviewedById: 'users',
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
  payoutRequestId: 'company-payout',
};
