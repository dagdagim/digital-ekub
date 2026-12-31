import type { FormCopy } from '@digital-ekub/web-kit/forms';

/** This moment as a `datetime-local` value, in the customer's own time zone. */
const now = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Wallets and banks a pot can be sent to (the API accepts these codes). */
export const PROVIDERS = [
  ['TELEBIRR', 'telebirr'],
  ['CBE_BIRR', 'CBE Birr'],
  ['MPESA_ET', 'M-Pesa'],
  ['BANK:CBE', 'Commercial Bank of Ethiopia'],
  ['BANK:AWASH', 'Awash Bank'],
  ['BANK:ABYSSINIA', 'Bank of Abyssinia'],
  ['BANK:DASHEN', 'Dashen Bank'],
  ['BANK:HIBRET', 'Hibret Bank'],
] as const;
export const WALLETS = PROVIDERS.slice(0, 3);

const providerNames = new Map<string, string>(PROVIDERS);
export const providerName = (code: string) => providerNames.get(code) ?? code.replace(/^BANK:/, '');

export const DISPUTE_TOPICS = [
  ['PAYMENT_NOT_RECORDED', 'I paid, but it does not show'],
  ['INCORRECT_AMOUNT', 'An amount is wrong'],
  ['PAYOUT_NOT_RECEIVED', 'I did not receive the pot'],
  ['UNAUTHORISED_TRANSACTION', 'I did not make this payment'],
  ['ORGANIZER_MISCONDUCT', 'A problem with the organizer'],
  ['MEMBER_DEFAULT', 'A member stopped paying'],
  ['REFUND_REQUEST', 'I want money back'],
  ['ACCOUNT_ACCESS', 'I cannot use my account'],
  ['OTHER', 'Something else'],
] as const;
const topics = new Map<string, string>(DISPUTE_TOPICS);
export const topicText = (code: string) => topics.get(code) ?? code;

const E = '/api/v1/ekubs/{id}';

/** How each operation is asked in this app: plain questions, sensible starting answers. */
export const FORM_COPY: Record<string, FormCopy> = {
  [`POST ${E}/members/me/confirm`]: {
    intro: 'You confirm that you read the rules and the agreement of this Ekub and will pay every round.',
  },
  [`POST ${E}/invitations`]: {
    submit: 'Create invitation',
    fields: {
      channel: {
        label: 'How to invite',
        options: [
          ['CODE', 'With a code they type in'],
          ['LINK', 'With a link I send them'],
          ['DIRECT', 'One phone number'],
        ],
        initial: 'CODE',
      },
      phone: { label: 'Their phone number', hint: 'Only when you invite one phone number.' },
      maxUses: { label: 'How many people can use it' },
      expiresInHours: { label: 'Hours until it expires', hint: '72 hours if you leave it empty.' },
    },
  },
  [`POST ${E}/announcements`]: {
    submit: 'Post',
    fields: { title: { label: 'Title' }, body: { label: 'Message' } },
  },
  [`POST ${E}/submit`]: {
    intro: 'The people you invite can join once this is done.',
  },
  [`POST ${E}/activate`]: {
    intro: 'This starts the first round. After that the rules and the order are fixed.',
  },
  [`POST ${E}/positions`]: {
    intro: 'Members take the pot in the order they joined.',
  },
  [`PATCH ${E}/members/{membershipId}`]: {
    fields: {
      role: {
        label: 'Role',
        options: [
          ['MEMBER', 'Member'],
          ['GROUP_ADMIN', 'Helper: can see payments and post announcements'],
        ],
      },
    },
  },
  [`DELETE ${E}/members/{membershipId}`]: {
    fields: {
      reasonCode: {
        label: 'Why',
        options: [
          ['MEMBER_REQUEST', 'They asked to leave'],
          ['NOT_RESPONDING', 'They do not answer'],
          ['RULES_BROKEN', 'They broke the rules'],
          ['OTHER', 'Another reason'],
        ],
      },
      note: { label: 'Note' },
    },
  },
  'POST /api/v1/applications/{id}/approve': { intro: 'They become a member straight away.' },
  'POST /api/v1/applications/{id}/reject': {
    fields: {
      reasonCode: {
        label: 'Why',
        options: [
          ['NO_PLACES', 'There are no places left'],
          ['NOT_KNOWN', 'We do not know them'],
          ['OTHER', 'Another reason'],
        ],
      },
      note: { label: 'Note' },
    },
  },
  'POST /api/v1/contributions/{id}/off-platform': {
    fields: {
      method: {
        label: 'How you paid',
        options: [
          ['CASH', 'Cash'],
          ['MOBILE_MONEY_P2P', 'telebirr, M-Pesa or CBE Birr'],
          ['BANK_TRANSFER', 'Bank transfer'],
          ['OTHER', 'Another way'],
        ],
      },
      paidAt: { label: 'When', initial: now },
      externalReference: {
        label: 'Transaction number',
        hint: 'From the SMS or receipt. It helps the receiver find your payment.',
      },
    },
  },
  'POST /api/v1/contributions/{id}/pay': {
    fields: {
      providerCode: { label: 'Pay with', options: WALLETS },
      payerAccount: { label: 'Phone number of the wallet', hint: 'You get a request to approve on it.' },
      returnUrl: { hide: true },
    },
  },
  'POST /api/v1/contribution-records/{id}/attest': {
    fields: {
      decision: {
        label: 'Did you receive it?',
        options: [
          ['CONFIRM', 'Yes, I received it'],
          ['DENY', 'No, it did not reach me'],
        ],
      },
      reason: {
        label: 'If it did not reach you: why?',
        hint: 'Needed to say no. The payer reads it, so they can check their transfer or open a dispute.',
      },
      note: { hide: true },
    },
  },
  'POST /api/v1/users/me/payout-accounts': {
    submit: 'Save account',
    fields: {
      providerCode: { label: 'Wallet or bank', options: PROVIDERS },
      accountIdentifier: { label: 'Phone or account number' },
      accountHolderName: {
        label: 'Name on the account',
        hint: 'It must match the name on your ID.',
      },
      makeDefault: { label: 'Send my pots to this account', initial: true },
    },
  },
  'PATCH /api/v1/users/me': {
    submit: 'Save',
    fields: {
      displayName: { label: 'Name other members see' },
      dateOfBirth: { label: 'Date of birth' },
      preferredLocale: {
        label: 'Language of messages',
        options: [
          ['am', 'አማርኛ'],
          ['en', 'English'],
        ],
      },
    },
  },
  'POST /api/v1/users/me/phone-change': {
    submit: 'Send the code',
    intro: 'We send a code to the new number.',
    fields: { newPhone: { label: 'New phone number' } },
  },
  'POST /api/v1/disputes': {
    submit: 'Send',
    fields: {
      category: { label: 'What is it about', options: DISPUTE_TOPICS },
      description: {
        label: 'What happened',
        hint: 'Say who, when and how much. Our team reads every case.',
      },
    },
  },
  'POST /api/v1/disputes/{id}/messages': { fields: { body: { label: 'Message' } } },
  'POST /api/v1/subscriptions': {
    fields: {
      providerCode: { label: 'Pay with', options: WALLETS },
      payerAccount: { label: 'Phone number of the wallet' },
      returnUrl: { hide: true },
    },
  },
  'POST /api/v1/subscriptions/me/cancel': {
    fields: { atPeriodEnd: { label: 'Keep it until the period I paid for ends', initial: true } },
  },
};
