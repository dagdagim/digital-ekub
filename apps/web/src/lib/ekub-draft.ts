import { msg } from '@/i18n/translate';
import { timesMoney } from '@digital-ekub/web-kit/format';

/*
 * The Create / Edit Ekub form as plain data: its answers, the rules the API expects, and the dates
 * they lead to. The API checks everything again (apps/api domain/rules.ts and schedule.ts).
 */

export type Frequency = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type LateFee = 'NONE' | 'FIXED' | 'BASIS_POINTS';

export interface Draft {
  name: string;
  description: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  operatingMode: 'TRACKING' | 'PROVIDER_COLLECTED' | 'PARTNER_HELD';
  amount: string;
  frequency: Frequency;
  members: string;
  startDate: string;
  payWithinDays: string;
  payByTime: string;
  /**
   * Who members pay. The organizer or each winner: the organizer needs a paid plan. Digital Ekub's
   * account: no plan, but the organizer accepts the organizer agreement and its commission first.
   */
  collector: 'RECIPIENT_DIRECT' | 'ORGANIZER' | 'COMPANY';
  /** When the organizer collects: which of their receiving accounts members pay into. */
  payToAccountId: string;
  /** Editing: the account members pay into now, in words; kept unless another is picked. */
  currentPayTo: string;
  order: 'PREDETERMINED_ROTATION' | 'ORGANIZER_MANAGED' | 'MEMBER_AGREED' | 'RANDOM_DRAW';
  graceHours: string;
  payoutAfterDays: string;
  defaultAfterDays: string;
  shortfall: 'BLOCK_UNTIL_SETTLED' | 'PAY_PRO_RATA_WITH_CONSENT' | 'ORGANIZER_GUARANTEE';
  lateFee: LateFee;
  lateFeeAmount: string;
  lateFeePercent: string;
  minKyc: 'L1_BASIC' | 'L2_VERIFIED';
  approveEach: boolean;
  minAge: string;
  locale: 'en' | 'am';
  agreement: string;
  /** Goal Ekub: what members save for, and the target per member. Both or neither. */
  goalName: string;
  goalAmount: string;
  /** Editing: the Ekub had a goal, so emptying both fields removes it. */
  hadGoal: boolean;
}

export type DraftErrors = Partial<Record<keyof Draft, string>>;

/** Deadline, grace and payout days that always fit inside one period. */
export const TIMING: Record<
  Frequency,
  Pick<Draft, 'payWithinDays' | 'graceHours' | 'payoutAfterDays'> & { maxPayWithin: number }
> = {
  DAILY: { payWithinDays: '0', graceHours: '12', payoutAfterDays: '0', maxPayWithin: 0 },
  WEEKLY: { payWithinDays: '2', graceHours: '24', payoutAfterDays: '1', maxPayWithin: 6 },
  BIWEEKLY: { payWithinDays: '3', graceHours: '24', payoutAfterDays: '1', maxPayWithin: 13 },
  MONTHLY: { payWithinDays: '5', graceHours: '48', payoutAfterDays: '1', maxPayWithin: 27 },
};

const EVERY: Record<Frequency, string> = {
  DAILY: 'every day',
  WEEKLY: 'every week',
  BIWEEKLY: 'every two weeks',
  MONTHLY: 'every month',
};

/** Today in Addis Ababa plus `days`, as YYYY-MM-DD. */
export function addisDate(days: number, now = Date.now()): string {
  return new Date(now + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

export function emptyDraft(now = Date.now()): Draft {
  return {
    name: '',
    description: '',
    visibility: 'PRIVATE',
    operatingMode: 'TRACKING',
    amount: '',
    frequency: 'WEEKLY',
    members: '',
    startDate: addisDate(14, now),
    payByTime: '18:00',
    payWithinDays: TIMING.WEEKLY.payWithinDays,
    graceHours: TIMING.WEEKLY.graceHours,
    payoutAfterDays: TIMING.WEEKLY.payoutAfterDays,
    collector: 'RECIPIENT_DIRECT',
    payToAccountId: '',
    currentPayTo: '',
    order: 'PREDETERMINED_ROTATION',
    defaultAfterDays: '14',
    shortfall: 'BLOCK_UNTIL_SETTLED',
    lateFee: 'NONE',
    lateFeeAmount: '',
    lateFeePercent: '',
    minKyc: 'L1_BASIC',
    approveEach: false,
    minAge: '18',
    locale: 'en',
    agreement: '',
    goalName: '',
    goalAmount: '',
    hadGoal: false,
  };
}

/** "2,500" or "2500.5" → "2500.00" / "2500.50"; null when it is not an amount. */
export function toAmount(v: string): string | null {
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(v.replace(/[,\s]/g, ''));
  return m ? `${m[1]!.replace(/^0+(?=\d)/, '')}.${(m[2] ?? '').padEnd(2, '0')}` : null;
}

const whole = (v: string): number | null => (/^\d{1,4}$/.test(v.trim()) ? Number(v) : null);

function addPeriods(date: string, f: Frequency, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (f !== 'MONTHLY') {
    const days = f === 'DAILY' ? 1 : f === 'WEEKLY' ? 7 : 14;
    return new Date(Date.UTC(y, m - 1, d + days * n)).toISOString().slice(0, 10);
  }
  // The same day each month, or the month's last day when it is shorter.
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

export interface Outlook {
  pot: { amount: string; currency: string } | null;
  members: number | null;
  firstDeadline: string | null;
  lastRound: string | null;
}

/** What the answers add up to, for the summary beside the form. */
export function outlook(d: Draft): Outlook {
  const amount = toAmount(d.amount);
  const members = whole(d.members);
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(d.startDate);
  const within = whole(d.payWithinDays);
  return {
    pot: amount && members ? timesMoney({ amount, currency: 'ETB' }, members) : null,
    members,
    firstDeadline: dated && within !== null ? addPeriods(d.startDate, 'DAILY', within) : null,
    lastRound: dated && members ? addPeriods(d.startDate, d.frequency, members - 1) : null,
  };
}

const grouped = (amount: string) => {
  const [w = '0', f = '00'] = amount.split('.');
  return `${w.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${f === '00' ? '' : `.${f}`}`;
};

/** The agreement in plain English, from the answers. The organizer can edit it. */
export function agreementText(d: Draft): string {
  const amount = toAmount(d.amount);
  const members = whole(d.members);
  if (!amount || !members) return '';
  const days = whole(d.payWithinDays) ?? 0;
  const when =
    days === 0
      ? `by ${d.payByTime} on the day the round starts`
      : `by ${d.payByTime}, ${days} ${days === 1 ? 'day' : 'days'} after the round starts`;
  const feeAmount = toAmount(d.lateFeeAmount);
  const fee =
    d.lateFee === 'FIXED' && feeAmount
      ? ` A late payment costs ${grouped(feeAmount)} birr more.`
      : d.lateFee === 'BASIS_POINTS' && d.lateFeePercent
        ? ` A late payment costs ${d.lateFeePercent}% more.`
        : '';
  return (
    `This Ekub has ${members} members. Each member pays ${grouped(amount)} birr ${EVERY[d.frequency]}, ${when}. ` +
    `Each round one member receives the whole pot, in the agreed order, and every member receives it once. ` +
    `A member who has received the pot keeps paying until the last round.${fee}`
  );
}

function feePercent(v: string): number | null {
  return /^\d{1,2}(\.\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v) * 100) : null;
}

/** Problems to show beside the fields, in form order. `{}` when the draft can be sent. */
export function check(d: Draft, now = Date.now()): DraftErrors {
  const e: DraftErrors = {};
  const members = whole(d.members);
  const within = whole(d.payWithinDays);
  const max = TIMING[d.frequency].maxPayWithin;
  const range = (v: string, min: number, hi: number) => {
    const n = whole(v);
    return n !== null && n >= min && n <= hi;
  };
  if (d.name.trim().length < 3) e.name = msg('Give it a name of at least 3 letters');
  const amount = toAmount(d.amount);
  if (!amount || /^0\.00$/.test(amount)) e.amount = msg('Enter the amount in birr, like 2500');
  if (members === null || members < 2 || members > 500) e.members = msg('Enter a number from 2 to 500');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.startDate) || d.startDate < addisDate(1, now))
    e.startDate = msg('Choose a date from tomorrow on');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.payByTime)) e.payByTime = msg('Enter a time, like 18:00');
  if (within === null || within > max)
    e.payWithinDays =
      max === 0
        ? msg('A daily Ekub is paid the same day: enter 0')
        : (WITHIN_TEXT[max] ?? `Enter 0 to ${max} days`);
  if (!range(d.graceHours, 0, 168)) e.graceHours = msg('Enter 0 to 168 hours');
  if (!range(d.payoutAfterDays, 0, 14)) e.payoutAfterDays = msg('Enter 0 to 14 days');
  if (d.operatingMode === 'TRACKING' && d.collector === 'ORGANIZER' && !d.payToAccountId && !d.currentPayTo)
    e.payToAccountId = msg('Choose the account members pay into');
  if (!range(d.defaultAfterDays, 1, 90)) e.defaultAfterDays = msg('Enter 1 to 90 days');
  if (d.lateFee === 'FIXED' && !toAmount(d.lateFeeAmount)) e.lateFeeAmount = msg('Enter the fee in birr');
  if (d.lateFee === 'BASIS_POINTS' && !feePercent(d.lateFeePercent))
    e.lateFeePercent = msg('Enter a percentage, like 2');
  if (!range(d.minAge, 18, 100)) e.minAge = msg('Enter 18 or more');
  if (d.goalName.trim() || d.goalAmount.trim()) {
    if (d.goalName.trim().length < 3) e.goalName = msg('Say what it is for, in at least 3 letters');
    const goal = toAmount(d.goalAmount);
    if (!goal || /^0\.00$/.test(goal)) e.goalAmount = msg('Enter the target in birr, like 12000');
  }
  if (d.agreement.trim().length < 50)
    e.agreement = msg('Write at least 50 characters, so everyone agrees to the same thing');
  return e;
}

/** The request body. Call it only when `check` found nothing. */
export function toBody(d: Draft) {
  const goal =
    d.goalName.trim() && toAmount(d.goalAmount)
      ? { name: d.goalName.trim(), amount: toAmount(d.goalAmount)! }
      : d.hadGoal
        ? null
        : undefined;
  return {
    name: d.name.trim(),
    goal,
    description: d.description.trim() || undefined,
    visibility: d.visibility,
    operatingMode: d.operatingMode,
    rules: {
      contributionAmount: toAmount(d.amount)!,
      frequency: d.frequency,
      maxMembers: Number(d.members),
      startDate: d.startDate,
      deadline: { offsetDays: Number(d.payWithinDays), localTime: d.payByTime },
      gracePeriodHours: Number(d.graceHours),
      defaultAfterDays: Number(d.defaultAfterDays),
      payoutOffsetDays: Number(d.payoutAfterDays),
      payoutAllocationMethod: d.order,
      contributionCollector: d.operatingMode === 'TRACKING' ? d.collector : ('PLATFORM' as const),
      // Left out, the API keeps the account already chosen; it drops it when nobody collects.
      payTo:
        d.operatingMode === 'TRACKING' && d.collector === 'ORGANIZER' && d.payToAccountId
          ? { payoutAccountId: d.payToAccountId }
          : undefined,
      shortfallPolicy: d.shortfall,
      lateFee:
        d.lateFee === 'FIXED'
          ? { type: d.lateFee, amount: toAmount(d.lateFeeAmount)! }
          : d.lateFee === 'BASIS_POINTS'
            ? { type: d.lateFee, basisPoints: feePercent(d.lateFeePercent)! }
            : { type: 'NONE' as const },
      minKycLevel: d.minKyc,
      requiresJoinApproval: d.approveEach,
      agreement: { locale: d.locale, text: d.agreement.trim() },
    },
  };
}

/**
 * Parts of the rules the form does not ask about. Sent on create only, so editing never replaces
 * notes that were written some other way.
 */
export function createOnlyRules(d: Draft) {
  return {
    membershipRequirements: { minAge: Number(d.minAge) },
    cancellationPolicy: { notes: 'The Ekub can be cancelled only before it starts.' },
    exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' as const },
  };
}

/** Which answer an API field error belongs to. */
const API_FIELD: Record<string, keyof Draft> = {
  name: 'name',
  description: 'description',
  visibility: 'visibility',
  operatingMode: 'operatingMode',
  'rules.contributionAmount': 'amount',
  'rules.frequency': 'frequency',
  'rules.maxMembers': 'members',
  'rules.startDate': 'startDate',
  'rules.deadline.offsetDays': 'payWithinDays',
  'rules.deadline.localTime': 'payByTime',
  'rules.gracePeriodHours': 'graceHours',
  'rules.payoutOffsetDays': 'payoutAfterDays',
  'rules.defaultAfterDays': 'defaultAfterDays',
  'rules.contributionCollector': 'collector',
  'rules.payTo': 'payToAccountId',
  'rules.payTo.payoutAccountId': 'payToAccountId',
  'rules.lateFee.amount': 'lateFeeAmount',
  'rules.lateFee.basisPoints': 'lateFeePercent',
  'rules.minKycLevel': 'minKyc',
  'rules.membershipRequirements.minAge': 'minAge',
  'rules.agreement.text': 'agreement',
  'goal.name': 'goalName',
  'goal.amount': 'goalAmount',
};
const API_CODE: Record<string, string> = {
  OUT_OF_RANGE: msg('This is outside the allowed range'),
  PLAN_LIMIT: msg('Your plan does not allow this many members'),
  POT_OVER_PLAN: msg(
    'Each round’s pot is more than your plan allows. Lower the amount or members, or choose a bigger plan.',
  ),
  MUST_BE_FUTURE: msg('Choose a date from tomorrow on'),
  TOO_HIGH: msg('This fee is higher than allowed'),
  LENGTH: msg('Write at least 50 characters'),
  REQUIRED: msg('Fill this in'),
};

/** The day limits of each rhythm, as whole sentences. */
const WITHIN_TEXT: Record<number, string> = {
  6: msg('Enter 0 to 6 days'),
  13: msg('Enter 0 to 13 days'),
  27: msg('Enter 0 to 27 days'),
};

export function apiErrors(
  list: ReadonlyArray<{ field?: string; code?: string; message?: string }>,
): DraftErrors {
  const e: DraftErrors = {};
  for (const item of list) {
    const key = item.field ? API_FIELD[item.field] : undefined;
    if (key) e[key] ??= API_CODE[item.code ?? ''] ?? item.message ?? msg('Check this answer');
  }
  return e;
}

interface GroupLike {
  name: string;
  goal?: { name: string; amount: { amount: string } } | null;
  description: string | null;
  visibility: string;
  operatingMode: string;
  rules: {
    contribution: { amount: string };
    frequency: string;
    maxMembers: number;
    startDate: string;
    deadline: { offsetDays?: number; localTime?: string };
    gracePeriodHours: number;
    defaultAfterDays: number;
    payoutOffsetDays: number;
    payoutAllocationMethod: string;
    contributionCollector: string;
    payTo?: { accountName: string; accountMasked: string } | null;
    shortfallPolicy: string;
    lateFee: unknown;
    minKycLevel: string;
    requiresJoinApproval: boolean;
    membershipRequirements: unknown;
    agreement: unknown;
  };
}

/** The answers behind an existing Ekub, for editing it. */
export function fromGroup(g: GroupLike): Draft {
  const r = g.rules;
  const fee = (r.lateFee ?? {}) as {
    type?: LateFee;
    amount?: { amount: string } | null;
    basisPoints?: number | null;
  };
  const agreement = (r.agreement ?? {}) as { locale?: Draft['locale']; text?: string };
  const base = emptyDraft();
  return {
    ...base,
    name: g.name,
    description: g.description ?? '',
    visibility: g.visibility as Draft['visibility'],
    operatingMode: g.operatingMode as Draft['operatingMode'],
    amount: r.contribution.amount.replace(/\.00$/, ''),
    frequency: r.frequency as Frequency,
    members: String(r.maxMembers),
    startDate: r.startDate.slice(0, 10),
    payWithinDays: String(r.deadline.offsetDays ?? 0),
    payByTime: r.deadline.localTime ?? base.payByTime,
    collector:
      r.contributionCollector === 'ORGANIZER' || r.contributionCollector === 'COMPANY'
        ? r.contributionCollector
        : 'RECIPIENT_DIRECT',
    currentPayTo: r.payTo ? `${r.payTo.accountName} · ${r.payTo.accountMasked}` : '',
    order: r.payoutAllocationMethod as Draft['order'],
    graceHours: String(r.gracePeriodHours),
    payoutAfterDays: String(r.payoutOffsetDays),
    defaultAfterDays: String(r.defaultAfterDays),
    shortfall: r.shortfallPolicy as Draft['shortfall'],
    lateFee: fee.type ?? 'NONE',
    lateFeeAmount: fee.amount?.amount ?? '',
    lateFeePercent: fee.basisPoints ? String(fee.basisPoints / 100) : '',
    minKyc: r.minKycLevel === 'L2_VERIFIED' ? 'L2_VERIFIED' : 'L1_BASIC',
    approveEach: r.requiresJoinApproval,
    minAge: String((r.membershipRequirements as { minAge?: number } | null)?.minAge ?? 18),
    locale: agreement.locale ?? 'en',
    agreement: agreement.text ?? '',
    goalName: g.goal?.name ?? '',
    goalAmount: g.goal ? g.goal.amount.amount.replace(/\.00$/, '') : '',
    hadGoal: Boolean(g.goal),
  };
}
