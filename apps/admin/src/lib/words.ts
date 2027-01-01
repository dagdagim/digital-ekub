import type { FormCopy } from '@digital-ekub/web-kit/ui';

/**
 * The portal's words. Staff should not have to know the API's codes: each code that would not
 * read well by itself has its plain words here, and each action says what it does.
 */
export const CODES: Record<string, string> = {
  // ID checks
  L0_PHONE: 'Phone only',
  L1_BASIC: 'Basic check',
  L2_VERIFIED: 'Full check',
  FAYDA_NATIONAL_ID: 'Fayda national ID',
  KEBELE_ID: 'Kebele ID',
  DRIVING_LICENSE: 'Driving licence',
  CLAIM: 'Started checking',
  APPROVE: 'Approved',
  REJECT: 'Rejected',
  REQUEST_INFO: 'Asked for more',
  DOCUMENT_UNREADABLE: 'The photo cannot be read',
  DOCUMENT_EXPIRED: 'The ID is out of date',
  DOCUMENT_INVALID: 'This is not a valid ID',
  NAME_MISMATCH: 'The name is different',
  DOB_MISMATCH: 'The date of birth is different',
  SELFIE_MISMATCH: 'The face is different',
  SELFIE: 'Face, looking straight',
  SELFIE_LEFT: 'Face turned left',
  SELFIE_RIGHT: 'Face turned right',
  LIVENESS_FRAME: 'Live face check',
  TURN_LEFT: 'Turns to their left',
  TURN_RIGHT: 'Turns to their right',
  LOOK_UP: 'Looks up',
  LOOK_DOWN: 'Looks down',
  OPEN_MOUTH: 'Opens the mouth',
  BLINK: 'Eyes closed (blink)',
  SMILE: 'Smiles',
  UNDERAGE: 'Too young',
  ADDITIONAL_DOCUMENT_NEEDED: 'Another document is needed',
  // People and Ekubs
  PENDING_VERIFICATION: 'Phone not confirmed',
  DELETION_REQUESTED: 'Asked to delete',
  SUPER_ADMIN: 'Main administrator',
  PENDING_REVIEW: 'To approve',
  RECRUITING: 'Joining',
  READY: 'Ready to start',
  UNVERIFIED: 'Not checked',
  VERIFIED: 'Checked',
  REVOKED: 'Check removed',
  TRACKING: 'Keeps the book',
  PROVIDER_COLLECTED: 'Collects the money',
  PREDETERMINED_ROTATION: 'Joining order',
  ORGANIZER_MANAGED: 'The organizer decides',
  MEMBER_AGREED: 'Members agree',
  RECIPIENT_DIRECT: 'Paid to the receiver',
  BLOCK_UNTIL_SETTLED: 'Wait until all have paid',
  PAY_PRO_RATA_WITH_CONSENT: 'Pay what is there',
  ORGANIZER_GUARANTEE: 'The organizer covers it',
  // Disputes
  PAYMENT_NOT_RECORDED: 'Payment does not show',
  INCORRECT_AMOUNT: 'Wrong amount',
  PAYOUT_NOT_RECEIVED: 'Pot did not arrive',
  UNAUTHORISED_TRANSACTION: 'Payment they did not make',
  ORGANIZER_MISCONDUCT: 'Trouble with the organizer',
  MEMBER_DEFAULT: 'A member stopped paying',
  REFUND_REQUEST: 'Wants money back',
  ACCOUNT_ACCESS: 'Cannot use the account',
  AWAITING_INFO: 'Waiting for the customer',
  UNDER_REVIEW: 'Being checked',
  INTERNAL: 'Only staff',
  PARTICIPANTS: 'The people in the dispute',
  // Money
  PENDING_PROVIDER: 'Waiting for the provider',
  SUCCEEDED: 'Paid',
  NEEDS_REVIEW: 'Needs a look',
  PENDING_APPROVAL: 'To approve',
  EXECUTING: 'On the way',
  EXECUTED: 'Done',
  REQUESTED: 'To approve',
  AWAITING_RECIPIENT_CONFIRMATION: 'Waiting for the receiver',
  CONTRIBUTION: 'Round payment',
  COLLECTION: 'Money in',
  DISBURSEMENT: 'Money out',
  AMOUNT_MISMATCH: 'Different amount',
  STATUS_MISMATCH: 'Different status',
  MISSING_INTERNAL: 'Missing in our books',
  MISSING_AT_PROVIDER: 'Missing at the provider',
  RESOLVED_NO_ACTION: 'Solved, nothing to do',
  RESOLVED_ADJUSTED: 'Solved with a correction',
  CUSTODY: 'Money we hold',
  FEE_SCHEDULE_ACTIVATION: 'Start a new fee',
  ROLE_GRANT: 'Change a staff role',
  LEDGER_ADJUSTMENT: 'Correct the books',
  OBLIGATION_WAIVER: 'Drop a payment',
  SYSTEM_CONFIG_CHANGE: 'Change a setting',
  GROUP_TERMINATION: 'End an Ekub',
  COMPANY_ACCOUNT_ACTIVATION: 'Turn on an account that receives money',
  COMPANY_PAYOUT: 'Pay a pot from Digital Ekub’s account',
  GUARANTEE_COVER: 'Cover a missed payment',
  TO_DECIDE: 'Waiting on me',
  ASKED_BY_ME: 'Asked by me',
  // Safety and system
  ACKNOWLEDGED: 'Seen',
  ACTIONED: 'Dealt with',
  DISMISSED: 'Not a problem',
  REPLAYED: 'Tried again',
  DISCARDED: 'Set aside',
};

/** Field names that need better words than their own. */
export const LABELS: Record<string, string> = {
  kycLevel: 'ID check',
  createdAt: 'Made on',
  updatedAt: 'Changed on',
  activatedAt: 'Started on',
  joinedAt: 'Joined',
  displayName: 'Name',
  visibility: 'Who can find it',
  operatingMode: 'What we do',
  verificationStatus: 'Checked by us',
  statusReason: 'Reason',
  memberCount: 'Members',
  maxMembers: 'Places',
  paymentsPerRound: 'Payments before each pot goes out',
  runByDigitalEkub: 'Run by Digital Ekub',
  goal: 'Goal (makes it a Goal Ekub)',
  activeSessions: 'Devices signed in',
  activeGroups: 'Ekubs',
  openDisputes: 'Open disputes',
  activeHolds: 'Holds',
  pii: 'Full contact details',
  kind: 'Account for',
  lastLoginAt: 'Last signed in',
  offsetDays: 'Days after the round starts',
  localTime: 'Time',
  basisPoints: 'Percent × 100',
  minAge: 'Youngest age',
  exitAfterActivation: 'Leaving after the start',
  userStatus: 'Account',
  position: 'Turn',
  phoneE164: 'Phone',
  raisedById: 'Reported by',
  respondentId: 'Reported about',
  assigneeId: 'Handled by',
  requestedById: 'Asked by',
  whoDecides: 'Who decides',
  youCanDecide: 'You can decide it',
  reviewedById: 'Checked by',
  approverId: 'By',
  authorId: 'Written by',
  organizerId: 'Organizer',
  subjectUserId: 'Person',
  payerUserId: 'Payer',
  groupId: 'Ekub',
  disputeId: 'Dispute',
  paymentId: 'Payment',
  paymentTransactionId: 'Payment',
  originalPaymentId: 'Payment',
  refundId: 'Refund',
  approvalRequestId: 'Approval',
  ledgerTransactionId: 'Book entry',
  journalTransactionId: 'Book entry',
  deadLetterId: 'Failed job',
  userId: 'Person',
  slaDueAt: 'Answer by',
  blocksPayout: 'Holds a payout',
  escalationLevel: 'Escalations',
  requiredApprovals: 'Approvals needed',
  eligibilitySnapshot: 'Checks before paying',
  attempts: 'Tries',
  decisionNote: 'Note',
  referenceCode: 'Code',
  roundNumber: 'Round',
  payload: 'What will change',
  events: 'What happened',
  numberOfRounds: 'Rounds',
  gracePeriodHours: 'Extra hours before late',
  defaultAfterDays: 'Unpaid after days',
  payoutOffsetDays: 'Days until the payout',
  payoutAllocationMethod: 'Order of turns',
  contributionCollector: 'Who is paid',
  shortfallPolicy: 'If someone does not pay',
  minKycLevel: 'ID check needed',
  requiresJoinApproval: 'Organizer approves each member',
  contribution: 'Each round',
  isBlocking: 'Can hold payouts',
  holdActive: 'Holds payouts',
};

export interface ActionCopy extends FormCopy {
  label: string;
  /** The main thing to do on the page. */
  primary?: boolean;
  /** Runs on one press. */
  instant?: boolean;
  done?: string;
}

const A = '/api/v1/admin';
const why = (hint: string) => ({ reason: { label: 'Why?', hint } });
const note = (label = 'Note', hint?: string) => ({ note: { label, hint } });
const LOGGED = 'Kept in the activity log.';
const DECISIONS = [
  ['APPROVE', 'Approve'],
  ['REJECT', 'Reject'],
] as const;
/** Where money comes in or goes out by hand. Other banks need the API. */
const PROVIDERS = [
  ['TELEBIRR', 'Telebirr'],
  ['CBE_BIRR', 'CBE Birr'],
  ['MPESA_ET', 'M-Pesa'],
  ['BANK:CBE', 'Commercial Bank of Ethiopia'],
  ['BANK:AWASH', 'Awash Bank'],
  ['BANK:DASHEN', 'Dashen Bank'],
  ['BANK:ABYSSINIA', 'Bank of Abyssinia'],
] as const;

/** Roles a new staff member can get without a second person. A Super administrator cannot. */
const STAFF_ROLES = [
  ['COMPLIANCE_OFFICER', 'Compliance officer (ID checks, disputes)'],
  ['SUPPORT_AGENT', 'Customer support agent'],
  ['FINANCE_OPERATOR', 'Finance operator'],
  ['FINANCE_APPROVER', 'Finance approver'],
  ['AUDITOR', 'Auditor (read-only)'],
] as const;

/** What each staff action is called and what it asks. */
export const ACTIONS: Record<string, ActionCopy> = {
  // ---------------------------------------------------------------- ID checks
  [`POST ${A}/kyc/{id}/claim`]: {
    label: 'Start checking',
    primary: true,
    instant: true,
    done: 'This one is yours. Compare the photo with the details, then decide.',
  },
  [`POST ${A}/kyc/{id}/approve`]: {
    label: 'Approve',
    primary: true,
    intro: 'The photo is clear, and the name and date of birth are the same. The customer gets a message.',
    submit: 'Yes, approve',
    fields: note('Note for colleagues'),
  },
  [`POST ${A}/kyc/{id}/request-info`]: {
    label: 'Ask for a new photo',
    intro: 'The customer gets a message and can send it again.',
    submit: 'Send the message',
    fields: { reasonCode: { label: 'What is wrong?' }, ...note('Note for colleagues') },
  },
  [`POST ${A}/kyc/{id}/reject`]: {
    label: 'Reject',
    intro: 'Use this when the ID is false or belongs to someone else. For a bad photo, ask for a new one.',
    fields: { reasonCode: { label: 'Why?' }, ...note('Note for colleagues') },
  },
  // ---------------------------------------------------------------- people
  [`POST ${A}/users/{id}/suspend`]: {
    label: 'Suspend this account',
    intro: 'The person is signed out everywhere and cannot sign in until you lift it.',
    fields: { reasonCode: { label: 'Reason, in one or two words' }, ...note() },
  },
  [`POST ${A}/users/{id}/reinstate`]: {
    label: 'Lift the suspension',
    primary: true,
    intro: 'The person can sign in again.',
    fields: { reasonCode: { label: 'Reason, in one or two words' }, ...note() },
  },
  [`POST ${A}/users/{id}/roles`]: {
    label: 'Change roles',
    intro: 'A second person must approve this before it happens.',
    submit: 'Ask for approval',
    fields: {
      roleKey: {
        label: 'Role',
        options: [
          ['SUPPORT_AGENT', 'Customer support'],
          ['COMPLIANCE_OFFICER', 'Compliance officer'],
          ['FINANCE_OPERATOR', 'Finance'],
          ['FINANCE_APPROVER', 'Finance approver'],
          ['AUDITOR', 'Auditor'],
          ['SUPER_ADMIN', 'Main administrator'],
          ['ORGANIZER', 'Verified organizer (customer)'],
        ],
      },
      action: {
        label: 'Do what?',
        options: [
          ['GRANT', 'Give this role'],
          ['REVOKE', 'Take it away'],
        ],
      },
      ...why('Your colleague reads this before approving.'),
    },
  },
  // ---------------------------------------------------------------- Ekubs
  [`POST ${A}/groups/{id}/verify`]: {
    label: 'Approve this Ekub',
    primary: true,
    intro: 'People can then find it and ask to join.',
    fields: note(),
  },
  [`POST ${A}/groups/{id}/revoke-verification`]: {
    label: 'Refuse, or take back approval',
    intro: 'A new Ekub goes back to its organizer as a draft. An approved one loses its check mark.',
    fields: why('The organizer may see this.'),
  },
  [`POST ${A}/groups/{id}/suspend`]: {
    label: 'Suspend this Ekub',
    intro: 'Payments and payouts wait until you start it again.',
    fields: why('The organizer may see this.'),
  },
  [`POST ${A}/groups/{id}/resume`]: {
    label: 'Start it again',
    primary: true,
    fields: why(LOGGED),
  },
  [`POST ${A}/rounds/{id}/suspend`]: { label: 'Stop one round', fields: why(LOGGED) },
  [`POST ${A}/rounds/{id}/resume`]: { label: 'Start one round again', fields: why(LOGGED) },
  // ---------------------------------------------------------------- disputes
  [`POST ${A}/disputes/{id}/assign`]: {
    label: 'Take it, or hand it over',
    primary: true,
    submit: 'Save',
    fields: {
      assigneeId: { label: 'ID of the colleague', hint: 'Leave it empty to take it yourself.' },
    },
  },
  [`POST ${A}/disputes/{id}/notes`]: {
    label: 'Write a message',
    submit: 'Send',
    fields: {
      body: { label: 'Message' },
      visibility: {
        label: 'Who can read it?',
        options: [
          ['PARTICIPANTS', 'The people in the dispute'],
          ['INTERNAL', 'Only staff'],
        ],
      },
      requestInfo: { label: 'Ask the customer to answer' },
    },
  },
  [`POST ${A}/disputes/{id}/resolve`]: {
    label: 'Give the answer',
    intro: 'This closes the dispute. The people in it read your answer.',
    submit: 'Close with this answer',
    fields: {
      outcome: {
        label: 'What did you find?',
        options: [
          ['RESOLVED', 'The problem was real and is solved'],
          ['REJECTED', 'There was no problem'],
        ],
      },
      resolutionCode: { label: 'Short name for the answer', hint: 'Such as PAYMENT_FOUND.' },
      summary: { label: 'Your answer' },
      payoutAction: {
        label: 'The payout in this dispute',
        options: [
          ['CONFIRM_PAID', 'It was paid'],
          ['VOID', 'It was not paid'],
        ],
      },
    },
  },
  [`POST ${A}/disputes/{id}/block-payout`]: {
    label: 'Hold or free the payout',
    fields: { blocked: { label: 'Hold the payout' }, ...why(LOGGED) },
  },
  [`POST ${A}/disputes/{id}/escalate`]: {
    label: 'Pass it up',
    intro: 'Someone senior looks at it next.',
    fields: why('What should they know?'),
  },
  // ---------------------------------------------------------------- money
  [`POST ${A}/payments/{id}/resolve`]: {
    label: 'Settle this payment',
    intro: 'First check with the provider what really happened.',
    fields: note('What did the provider say?'),
  },
  [`POST ${A}/payouts/{id}/approve`]: {
    label: 'Approve the payout',
    primary: true,
    intro: 'Check the name and the amount. The money is sent after the last approval.',
    submit: 'Yes, approve',
    fields: note(),
  },
  [`POST ${A}/payouts/{id}/reject`]: {
    label: 'Reject the payout',
    fields: note('Why?', 'The person who asked may read this.'),
  },
  [`POST ${A}/payouts/{id}/retry`]: {
    label: 'Try again',
    primary: true,
    intro: 'Makes a new payout for the same round. It must be approved again.',
  },
  [`POST ${A}/refunds`]: {
    label: 'New refund',
    intro: 'A colleague must approve it before the money goes back.',
    submit: 'Ask for approval',
    fields: {
      paymentId: { label: 'ID of the payment', hint: 'Copy it from the page of the payment.' },
      amount: { label: 'Amount in birr' },
      reasonCode: { label: 'Reason, in one or two words' },
      disputeId: { label: 'ID of the dispute' },
      contributionId: { label: 'ID of the round payment' },
    },
  },
  [`POST ${A}/refunds/{id}/approve`]: {
    label: 'Approve the refund',
    primary: true,
    intro: 'The money goes back to the person who paid.',
    submit: 'Yes, approve',
    fields: note(),
  },
  [`POST ${A}/refunds/{id}/reject`]: { label: 'Reject the refund', fields: note('Why?') },
  [`POST ${A}/approval-requests/{id}/decide`]: {
    label: 'Decide',
    primary: true,
    intro: 'Read what will change and why. You cannot approve what you asked for yourself.',
    submit: 'Save my decision',
    fields: {
      decision: {
        label: 'Do you agree?',
        options: [
          ['APPROVE', 'Yes, do it'],
          ['REJECT', 'No'],
        ],
      },
      ...note(),
    },
  },
  // ---------------------------------------------------------------- safety
  [`PATCH ${A}/risk-events/{id}`]: {
    label: 'Answer this warning',
    primary: true,
    submit: 'Save',
    fields: {
      status: {
        label: 'What did you find?',
        options: [
          ['ACKNOWLEDGED', 'I am looking at it (the hold stays)'],
          ['ACTIONED', 'It was real, and I dealt with it'],
          ['DISMISSED', 'It is not a problem'],
        ],
      },
      ...note('What did you do?'),
    },
  },
  [`POST ${A}/risk-events`]: {
    label: 'New warning',
    intro: 'Give a person, an Ekub, or both.',
    submit: 'Save',
    fields: {
      subjectUserId: { label: 'ID of the person' },
      groupId: { label: 'ID of the Ekub' },
      severity: { label: 'How serious?' },
      ...why('What did you see?'),
    },
  },
  // ---------------------------------------------------------------- bookkeeping
  [`POST ${A}/reports`]: {
    label: 'Make a report',
    primary: true,
    submit: 'Make it',
    fields: {
      type: {
        label: 'What about?',
        options: [
          ['TRANSACTIONS', 'Payments'],
          ['PAYOUTS', 'Payouts'],
          ['DISPUTES', 'Disputes'],
          ['AUDIT_LOG', 'Activity log'],
          ['TRIAL_BALANCE', 'Trial balance'],
        ],
      },
      groupId: { label: 'Only this Ekub', hint: 'Copy it from the page of the Ekub.' },
      book: { label: 'Which money' },
    },
  },
  [`POST ${A}/reconciliation/records/{id}/resolve`]: {
    label: 'Solve this',
    fields: {
      resolution: {
        label: 'What to do',
        options: [
          ['NO_ACTION', 'Nothing: it is explained'],
          ['ESCALATE', 'Pass it up'],
          ['ADJUST', 'Correct the books'],
        ],
      },
      ...note('Explain it'),
    },
  },
  [`POST ${A}/reconciliation/runs`]: { label: 'Compare now', primary: true, submit: 'Start' },
  [`POST ${A}/ledger/adjustments`]: {
    label: 'Correct the books',
    intro: 'For accountants. A second person must approve it.',
    submit: 'Ask for approval',
  },
  [`POST ${A}/ledger/integrity-check`]: {
    label: 'Check the books now',
    instant: true,
    done: 'The check has started.',
  },
  [`POST ${A}/fee-schedules`]: { label: 'New fee', submit: 'Save the draft' },
  [`POST ${A}/fee-schedules/{id}/submit`]: { label: 'Send for approval' },
  [`POST ${A}/plans`]: { label: 'New plan', submit: 'Save' },
  // ---------------------------------------------------------------- system
  [`POST ${A}/operations/monitor/run`]: { label: 'Check the system now', instant: true, done: 'Checked.' },
  [`POST ${A}/operations/fire-drill`]: {
    label: 'Send a test alert',
    intro: 'Makes a harmless alert, to see that it reaches the right people.',
    fields: note(),
  },
  [`POST ${A}/operations/alerts/{id}/acknowledge`]: { label: 'I am on it', fields: note() },
  [`POST ${A}/operations/alerts/{id}/resolve`]: { label: 'It is solved', fields: note() },
  [`POST ${A}/operations/dead-letters/{id}/replay`]: {
    label: 'Try again',
    primary: true,
    fields: note('Why is it safe now?'),
  },
  [`POST ${A}/operations/dead-letters/{id}/discard`]: { label: 'Set aside', fields: note('Why?') },
  [`PUT ${A}/config/{key}`]: {
    label: 'Change this setting',
    intro: 'A second person must approve it.',
    submit: 'Ask for approval',
    fields: { value: { label: 'New value' }, ...why('Your colleague reads this.') },
  },
  // ---------------------------------------------------------------- transfers we check by hand
  [`POST ${A}/manual-payments/{id}/decision`]: {
    label: 'Decide',
    primary: true,
    intro:
      'Find this transaction ID in our account statement. Approve only if the amount and the ID match. Look at the warnings first.',
    submit: 'Save the answer',
    fields: {
      decision: { label: 'The money', options: DECISIONS },
      reason: { label: 'Why? (needed to reject)', hint: 'The customer reads this.' },
    },
  },
  [`POST ${A}/deposits/{id}/decision`]: {
    label: 'Decide',
    primary: true,
    intro:
      'Find this transaction ID in our account statement. Approve only if the amount and the ID match. Look at the warnings first.',
    submit: 'Save the answer',
    fields: {
      decision: { label: 'The money', options: DECISIONS },
      reason: { label: 'Why? (needed to reject)', hint: 'The member reads this.' },
    },
  },
  // ---------------------------------------------------------------- company-run Ekubs
  [`POST ${A}/company-ekubs`]: {
    label: 'Start a company Ekub',
    intro:
      'We run it ourselves: members pay into our account and we send the pot. It stays a draft until a second admin lists it.',
    submit: 'Make the draft',
    fields: {
      name: { label: 'Name' },
      description: { label: 'What it is for' },
      rules: {
        label: 'Rules',
        hint: 'Amount, how often, places, start date, and the account members pay into (payTo).',
      },
    },
  },
  [`POST ${A}/company-ekubs/{id}/publish`]: {
    label: 'List it for customers',
    primary: true,
    instant: true,
    done: 'It is on the Ekub list now. People can ask to join.',
  },
  [`POST ${A}/company-ekubs/{id}/activate`]: {
    label: 'Start the Ekub',
    primary: true,
    instant: true,
    done: 'It has started. The first round is collecting.',
  },
  [`POST ${A}/company-ekubs/applications/{applicationId}/approve`]: {
    label: 'Let them join',
    primary: true,
    instant: true,
    done: 'They are in. They get a message.',
  },
  [`POST ${A}/company-ekubs/applications/{applicationId}/reject`]: {
    label: 'Say no',
    submit: 'Say no',
    fields: {
      reasonCode: {
        label: 'Why?',
        options: [
          ['ID_CHECK_TOO_LOW', 'ID check not enough'],
          ['PAYMENT_HISTORY', 'Missed payments before'],
          ['GROUP_FULL', 'The Ekub is full'],
          ['OTHER', 'Something else'],
        ],
      },
      note: { label: 'Message', hint: 'The person reads this.' },
    },
  },
  // ---------------------------------------------------------------- new staff
  [`POST ${A}/staff/signups/{id}/approve`]: {
    label: 'Approve',
    primary: true,
    intro:
      'Approve only someone you know, at their work email. They can sign in at once with the role you choose. ' +
      LOGGED,
    submit: 'Yes, approve',
    done: 'Approved. They can sign in now.',
    fields: { roleKey: { label: 'Role', options: STAFF_ROLES } },
  },
  [`POST ${A}/staff/signups/{id}/reject`]: {
    label: 'Reject',
    intro: 'The account is closed. The email can sign up again later. ' + LOGGED,
    submit: 'Yes, reject',
    done: 'Rejected.',
  },
  [`POST ${A}/staff/invitations`]: {
    label: 'Invite a staff member',
    primary: true,
    intro:
      'You get a link that works once, for 48 hours. Send it to the person yourself, for example by Telegram. ' +
      LOGGED,
    submit: 'Make the link',
    done: 'The link is ready. Copy it now: it is shown only once.',
    fields: {
      email: { label: 'Their work email' },
      roleKey: { label: 'Role', options: STAFF_ROLES },
    },
  },
  [`POST ${A}/staff/invitations/{id}/revoke`]: {
    label: 'Cancel the link',
    intro: 'The link stops working at once.',
    submit: 'Yes, cancel it',
    done: 'Cancelled.',
  },
  [`POST ${A}/swaps/{id}/decision`]: {
    label: 'Decide',
    primary: true,
    intro: 'Both members already agreed. Approve unless one of them may not get the pot on the new date.',
    submit: 'Save the answer',
    fields: {
      decision: { label: 'The swap', options: DECISIONS },
      note: { label: 'Note', hint: 'Both members read this.' },
    },
  },
  // ---------------------------------------------------------------- company payouts
  [`POST ${A}/company-payouts/rounds/{roundId}`]: {
    label: 'Start the payout',
    primary: true,
    intro:
      'Press “Look first” to check the receiver and the amount. A large payout waits for a second person.',
    fields: note(),
  },
  [`POST ${A}/company-payouts/{id}/sent`]: {
    label: 'I sent the money',
    primary: true,
    intro: 'Send the pot from our account first, then write what the transfer says.',
    submit: 'Save',
    fields: {
      providerCode: { label: 'Sent through', options: PROVIDERS },
      reference: { label: 'Transaction ID' },
      note: { label: 'Note' },
    },
  },
  [`POST ${A}/company-payouts/{id}/cancel`]: {
    label: 'Cancel this payout',
    fields: why(LOGGED),
  },
  [`POST ${A}/guarantee-covers`]: {
    label: 'Pay a missed payment from the fund',
    intro: 'The fund pays one member’s round payment, so the receiver still gets the whole pot.',
    fields: {
      obligationId: { label: 'ID of the payment due', hint: 'You find it on the member’s round.' },
      ...why(LOGGED),
    },
  },
  [`POST ${A}/company-accounts`]: {
    label: 'Add an account',
    intro: 'Customers will pay into it. It is used only after a second person approves.',
    submit: 'Ask for approval',
    fields: {
      providerCode: { label: 'Type', options: PROVIDERS },
      accountNumber: { label: 'Account or phone number' },
      accountHolderName: { label: 'In the name of', hint: 'Exactly as the bank or Telebirr shows it.' },
      ...why('Your colleague reads this.'),
    },
  },
  [`POST ${A}/company-accounts/{id}/disable`]: {
    label: 'Stop using it',
    intro: 'Customers will no longer see it. Payments already sent to it can still be checked.',
    fields: why(LOGGED),
  },
  // ---------------------------------------------------------------- looks (they change nothing)
  [`GET ${A}/manual-payments/{id}/evidence-url`]: {
    label: 'See the screenshot',
    instant: true,
    done: 'Here it is.',
  },
  [`GET ${A}/deposits/{id}/evidence-url`]: {
    label: 'See the screenshot',
    instant: true,
    done: 'Here it is.',
  },
  [`GET ${A}/company-payouts/rounds/{roundId}/preview`]: {
    label: 'Look first',
    instant: true,
    done: 'Here it is.',
  },
  [`GET ${A}/company-payouts/{id}/destination`]: {
    label: 'Where to send it',
    instant: true,
    done: 'The full account number. This look is kept in the activity log.',
  },
  [`GET ${A}/company-ekubs/{id}/applications`]: {
    label: 'Who asked to join',
    instant: true,
    done: 'Here it is.',
  },
  // ---------------------------------------------------------------- helpers
  [`POST ${A}/proxies/{id}/revoke`]: {
    label: 'End this help',
    intro: 'The helper can no longer act for the member. Both get a message.',
    fields: why(LOGGED),
  },
};

/** How long ago, in the largest whole unit: "3 days", "5 hours", "just now". */
export function since(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  const [n, unit] =
    minutes < 60
      ? [minutes, 'minute']
      : minutes < 1440
        ? [Math.floor(minutes / 60), 'hour']
        : [Math.floor(minutes / 1440), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
