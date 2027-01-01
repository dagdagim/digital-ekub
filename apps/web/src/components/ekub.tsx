'use client';

import Link from 'next/link';
import { humanizeCode, timesMoney } from '@digital-ekub/web-kit/format';
import { Money, Value } from '@digital-ekub/web-kit/ui';
import { useApi, type Data } from '@/lib/api';
import { useLocale, useT, type T } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';
import { roundState, STATE_LABEL } from '@/lib/round-state';
import { RoundTrack } from './track';
import { potCycle, roundAndPayment } from '@/lib/cadence';

type Ekub = Data<'/api/v1/ekubs'>['data'][number];
type Obligation = Data<'/api/v1/contributions'>['data'][number];
type Rules = Data<'/api/v1/ekubs/{id}'>['rules'];

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const DUE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Africa/Addis_Ababa',
});

/** "2026-12-25" → "25 Dec 2026" (a calendar date, no time zone shift). */
export function formatDay(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : DAY.format(d);
}

/** A deadline in Addis Ababa time: "Fri 25 Dec, 18:00". */
export function formatDue(iso: string): string {
  return DUE.format(new Date(iso));
}

const FREQUENCY: Record<string, string> = {
  DAILY: msg('Daily'),
  WEEKLY: msg('Weekly'),
  BIWEEKLY: msg('Every two weeks'),
  MONTHLY: msg('Monthly'),
};
/** Mid-sentence: "100 ETB weekly". */
const PER: Record<string, string> = {
  DAILY: msg('daily'),
  WEEKLY: msg('weekly'),
  BIWEEKLY: msg('every two weeks'),
  MONTHLY: msg('monthly'),
};
export const frequencyText = (f: string, t: T) => t(FREQUENCY[f] ?? humanizeCode(f));
export const perText = (f: string, t: T) => t(PER[f] ?? humanizeCode(f).toLowerCase());

/** Started, but its first round is still ahead. */
export const isAhead = (g: { status: string; startDate: string }, now = Date.now()) =>
  g.status === 'ACTIVE' &&
  g.startDate.slice(0, 10) > new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);

/** One line on where this Ekub is, and what it waits for. */
export function ekubLine(g: Ekub, currentRound: number | null, t: T): string {
  switch (g.status) {
    case 'DRAFT':
      return t('A draft only you can see');
    case 'PENDING_REVIEW':
      return t('Being reviewed before people can join');
    case 'RECRUITING': {
      const left = Math.max(g.maxMembers - g.memberCount, 0);
      if (left === 0) return t('Full, ready to start');
      return left === 1 ? t('1 place left to fill') : t('{n} places left to fill', { n: left });
    }
    case 'READY':
      return t('Starts {date}', { date: formatDay(g.startDate) });
    case 'ACTIVE':
      if (!currentRound && isAhead(g)) return t('First round {date}', { date: formatDay(g.startDate) });
      return currentRound
        ? t('Round {n} of {total}', { n: currentRound, total: g.maxMembers })
        : t('Running');
    default:
      return humanizeCode(g.status);
  }
}

/** Over or stopped: shown quietly, without a round line. */
const ENDED = ['CANCELLED', 'CLOSED', 'COMPLETED', 'TERMINATED'];

/** One Ekub: what it is called, the pot, what you pay, and the round line with your turn on it. */
export function EkubCard({ g }: { g: Ekub }) {
  const t = useT();
  // The list does not say which round is running; only a running Ekub needs the extra request.
  const detail = useApi('/api/v1/ekubs/{id}', { params: { id: g.id } }, { enabled: g.status === 'ACTIVE' });
  const current = detail.data?.progress?.currentRound ?? null;
  const done = detail.data?.progress?.roundsCompleted ?? 0;
  const mine = g.myMembership?.position ?? null;
  const ended = ENDED.includes(g.status);
  return (
    <Link href={`/ekubs/${g.id}`} className={`ekub-card ${ended ? 'ended' : ''}`}>
      <span className="ekub-card-top">
        <span className="ekub-card-name">
          <strong>{g.name}</strong>
          <span>
            {ekubLine(g, current, t)}
            {g.myMembership?.role === 'ORGANIZER' && ` · ${t('you organise it')}`}
          </span>
        </span>
        <span className="ekub-card-pot">
          <Money value={timesMoney(g.contribution, g.maxMembers)} size="lg" />
          <span>
            <Money value={g.contribution} /> {perText(g.frequency, t)}
          </span>
        </span>
      </span>
      {!ended && <RoundTrack total={g.maxMembers} current={current} done={done} mine={mine} />}
    </Link>
  );
}

/** One payment owed: which Ekub and round, when, how much. */
export function ObligationRow({ o }: { o: Obligation }) {
  const t = useT();
  const state = roundState(o);
  const day = new Date(state === 'paid' && o.settledAt ? o.settledAt : o.dueAt);
  return (
    <Link href={`/contributions/${o.id}`} className={`list-row round-row is-${state}`}>
      <span className="due-leaf" aria-hidden="true">
        <b>{LEAF_DAY.format(day)}</b>
        <small>{LEAF_MONTH.format(day)}</small>
      </span>
      <span className="list-main">
        <span className="list-title">{o.group.name}</span>
        <span className="list-meta">
          <span>{roundAndPayment(t, o)}</span>
          <span className={state === 'late' ? 'late' : undefined}>
            {state === 'paid'
              ? t('Paid {date}', { date: formatDue(o.settledAt ?? o.dueAt) })
              : t(state === 'late' ? 'Was due {date}' : 'Due {date}', { date: formatDue(o.dueAt) })}
          </span>
        </span>
      </span>
      <span className="row-end">
        <Money value={o.totalDue} />
        <span className="bill-tag">{t(STATE_LABEL[state])}</span>
      </span>
    </Link>
  );
}

const LEAF_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'Africa/Addis_Ababa' });
const LEAF_MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'Africa/Addis_Ababa' });

/** How a payment was proved. */
export const EVIDENCE: Record<string, string> = {
  PROVIDER_VERIFIED: msg('Confirmed by the payment provider'),
  PARTNER_VERIFIED: msg('Confirmed by the partner bank'),
  MUTUAL_ATTESTATION: msg('Confirmed by both sides'),
};

/** Rule codes as sentences a member would say. */
const PAYOUT_ORDER: Record<string, string> = {
  PREDETERMINED_ROTATION: msg('Fixed before the start, in the order people joined'),
  ORGANIZER_MANAGED: msg('Set by the organizer; every member confirms it'),
  MEMBER_AGREED: msg('Agreed between the members; everyone confirms it'),
  RANDOM_DRAW: msg('Drawn at random, in the open; anyone can check the draw'),
};
const COLLECTOR: Record<string, string> = {
  RECIPIENT_DIRECT: msg('The member whose turn it is collects directly'),
  ORGANIZER: msg('The organizer collects and hands over the pot'),
  PLATFORM: msg('Collected through Digital Ekub'),
  COMPANY: msg('Run by Digital Ekub: members pay Digital Ekub, which pays out each round'),
};
const KYC_LEVEL: Record<string, string> = {
  L0_PHONE: msg('A confirmed phone number'),
  L1_BASIC: msg('A checked ID (basic)'),
  L2_VERIFIED: msg('A checked ID (full)'),
};

/** The agreement members accept, as words. */
const LANGUAGE: Record<string, string> = {
  en: msg('English'),
  am: msg('Amharic'),
  om: msg('Afaan Oromo'),
};

/**
 * The agreement every member accepts. The standard text written from the answers comes in every
 * language, so each member reads it in theirs; text the organizer wrote is shown as written,
 * with the language it is in.
 */
export function Agreement({ rules }: { rules: Rules }) {
  const t = useT();
  const locale = useLocale();
  const a = rules.agreement as {
    text?: unknown;
    locale?: unknown;
    translations?: Record<string, string> | null;
  };
  if (typeof a?.text !== 'string') return null;
  const own = typeof a.locale === 'string' ? a.locale : 'en';
  const translated = a.translations?.[locale];
  const language = t(LANGUAGE[own] ?? own);
  return (
    <blockquote className="agreement">
      {translated ?? a.text}
      <footer>
        {t('Agreement, rules version {n}', { n: rules.version })}
        {own !== locale &&
          ` · ${
            translated
              ? t('The organizer chose {language}. This is the same agreement in your language.', {
                  language,
                })
              : t('Written by the organizer in {language}.', { language })
          }`}
      </footer>
    </blockquote>
  );
}

/** When each round's payment is due, counted from the day the round opens. */
export function deadlineText(days: number, time: string, t: T): string {
  if (days <= 0) return t('The day each round opens, by {time}', { time });
  if (days === 1) return t('The day after each round opens, by {time}', { time });
  return t('{days} days after each round opens, by {time}', { days, time });
}

/** How long after the deadline a payment still counts as on time. */
export function graceText(hours: number, t: T): string {
  if (hours <= 0) return t('As soon as the deadline passes');
  if (hours === 1) return t('1 hour after the deadline');
  return t('{hours} hours after the deadline', { hours });
}

/** The rules that matter to a member, in plain words; everything else behind "All rules". */
export function RulesSummary({
  rules,
  payoutPerRound,
}: {
  rules: Rules;
  payoutPerRound?: Data<'/api/v1/ekubs/{id}'>['payoutPerRound'];
}) {
  const deadline = rules.deadline as { offsetDays?: number; localTime?: string } | undefined;
  const lateFee = rules.lateFee as
    | { type?: string; amount?: { amount: string; currency: string } | null; basisPoints?: number | null }
    | undefined;
  const t = useT();
  const code = (map: Record<string, string>, c: string) => t(map[c] ?? humanizeCode(c));
  return (
    <>
      <Agreement rules={rules} />
      <dl className="fields">
        <div className="field">
          <dt>{t('Each member pays')}</dt>
          <dd>
            <Money value={rules.contribution} /> · {perText(rules.frequency, t)}
          </dd>
        </div>
        {payoutPerRound && (
          <div className="field">
            <dt>{t('Pot each round')}</dt>
            <dd>
              <Money value={payoutPerRound} />
            </dd>
          </div>
        )}
        {(rules.paymentsPerRound ?? 1) > 1 && (
          <div className="field">
            <dt>{t('When the pot goes out')}</dt>
            <dd>{t(...potCycle(rules.frequency, rules.paymentsPerRound))}</dd>
          </div>
        )}
        <div className="field">
          <dt>{t('Members and rounds')}</dt>
          <dd>
            {t('Up to {members} members · {rounds} rounds', {
              members: rules.maxMembers,
              rounds: rules.numberOfRounds,
            })}
          </dd>
        </div>
        <div className="field">
          <dt>{t('Starts')}</dt>
          <dd>{formatDay(rules.startDate)}</dd>
        </div>
        {deadline?.localTime && (
          <div className="field">
            <dt>{t('Payment deadline')}</dt>
            <dd>{deadlineText(deadline.offsetDays ?? 0, deadline.localTime, t)}</dd>
          </div>
        )}
        <div className="field">
          <dt>{t('Late after')}</dt>
          <dd>{graceText(rules.gracePeriodHours, t)}</dd>
        </div>
        <div className="field">
          <dt>{t('Payout order')}</dt>
          <dd>{code(PAYOUT_ORDER, rules.payoutAllocationMethod)}</dd>
        </div>
        <div className="field">
          <dt>{t('Who collects')}</dt>
          <dd>{code(COLLECTOR, rules.contributionCollector)}</dd>
        </div>
        <div className="field">
          <dt>{t('Late fee')}</dt>
          <dd>
            {lateFee?.type === 'FIXED' && lateFee.amount ? (
              <>
                <Money value={lateFee.amount} /> {t('for each late payment')}
              </>
            ) : lateFee?.type === 'BASIS_POINTS' && lateFee.basisPoints ? (
              t('{percent}% of the late payment', { percent: lateFee.basisPoints / 100 })
            ) : (
              t('None')
            )}
          </dd>
        </div>
        <div className="field">
          <dt>{t('Members need')}</dt>
          <dd>
            {code(KYC_LEVEL, rules.minKycLevel)}
            {rules.requiresJoinApproval ? ` · ${t('organizer approves each request')}` : ''}
          </dd>
        </div>
      </dl>
      {rules.platformFees && <PlatformFees fees={rules.platformFees} />}
      <details className="all-rules">
        <summary>{t('All rules')}</summary>
        <Value value={rules} />
      </details>
    </>
  );
}

type Fees = NonNullable<Rules['platformFees']>;

/** Company-run Ekubs: every charge Digital Ekub takes, with what it means for one full round. */
function PlatformFees({ fees }: { fees: Fees }) {
  const t = useT();
  const locale = useLocale();
  const rows = [
    { name: t('Service fee, from each payout'), item: fees.payoutServiceFee },
    { name: t('Guarantee fund, covers members who stop paying'), item: fees.guaranteeFund },
    { name: t('Share of late fees'), item: fees.lateFeeShare },
  ].filter((r) => r.item);
  return (
    <section className="platform-fees" aria-labelledby="fees-title">
      <h3 id="fees-title">{t('What Digital Ekub charges')}</h3>
      {rows.length === 0 ? (
        <p>{t('Nothing: no fees in this Ekub.')}</p>
      ) : (
        <dl className="fields">
          {rows.map((r) => (
            <div className="field" key={r.name}>
              <dt>{r.name}</dt>
              <dd>
                {disclosure(r.item!.disclosure, locale) || r.item!.label}
                {r.item!.exampleAmount && (
                  <span className="muted">
                    {' '}
                    · <Money value={r.item!.exampleAmount} /> {t('on one full round')}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="muted">
        {t('One full round: a pot of')} <Money value={fees.example.pot} />
        {t('; the member whose turn it is receives')}{' '}
        <strong>
          <Money value={fees.example.youReceive} />
        </strong>
        .
      </p>
    </section>
  );
}

/** The server writes each charge in all three languages; English when one is missing. */
function disclosure(d: Record<string, string | undefined>, locale: string): string {
  return d[locale] || d.en || '';
}
