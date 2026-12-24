'use client';

import Link from 'next/link';
import { humanizeCode, timesMoney } from '@digital-ekub/web-kit/format';
import { Icon, Money, Value } from '@digital-ekub/web-kit/ui';
import { useApi, type Data } from '@/lib/api';
import { RoundTrack } from './track';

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
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Every two weeks',
  MONTHLY: 'Monthly',
};
export const frequencyText = (f: string) => FREQUENCY[f] ?? humanizeCode(f);

/** Started, but its first round is still ahead. */
export const isAhead = (g: { status: string; startDate: string }, now = Date.now()) =>
  g.status === 'ACTIVE' &&
  g.startDate.slice(0, 10) > new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);

/** One line on where this Ekub is, and what it waits for. */
export function ekubLine(g: Ekub, currentRound: number | null): string {
  switch (g.status) {
    case 'DRAFT':
      return 'A draft only you can see';
    case 'PENDING_REVIEW':
      return 'Being reviewed before people can join';
    case 'RECRUITING': {
      const left = Math.max(g.maxMembers - g.memberCount, 0);
      return left === 0 ? 'Full, ready to start' : `${left} ${left === 1 ? 'place' : 'places'} left to fill`;
    }
    case 'READY':
      return `Starts ${formatDay(g.startDate)}`;
    case 'ACTIVE':
      if (!currentRound && isAhead(g)) return `First round ${formatDay(g.startDate)}`;
      return currentRound ? `Round ${currentRound} of ${g.maxMembers}` : 'Running';
    default:
      return humanizeCode(g.status);
  }
}

/** Over or stopped: shown quietly, without a round line. */
const ENDED = ['CANCELLED', 'CLOSED', 'COMPLETED', 'TERMINATED'];

/** One Ekub: what it is called, the pot, what you pay, and the round line with your turn on it. */
export function EkubCard({ g }: { g: Ekub }) {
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
            {ekubLine(g, current)}
            {g.myMembership?.role === 'ORGANIZER' && ' · you organise it'}
          </span>
        </span>
        <span className="ekub-card-pot">
          <Money value={timesMoney(g.contribution, g.maxMembers)} size="lg" />
          <span>
            <Money value={g.contribution} /> {frequencyText(g.frequency).toLowerCase()}
          </span>
        </span>
      </span>
      {!ended && <RoundTrack total={g.maxMembers} current={current} done={done} mine={mine} />}
    </Link>
  );
}

/** One payment owed: which Ekub and round, when, how much. */
export function ObligationRow({ o }: { o: Obligation }) {
  const late = o.status === 'OVERDUE' || (o.isLate && !o.settledAt);
  return (
    <Link href={`/contributions/${o.id}`} className="list-row">
      <span className={`lead-icon ${late ? 'bad' : o.status === 'SETTLED' ? 'good' : ''}`}>
        <Icon name={late ? 'alert' : o.status === 'SETTLED' ? 'check' : 'calendar'} />
      </span>
      <span className="list-main">
        <span className="list-title">{o.group.name}</span>
        <span className="list-meta">
          <span>Round {o.roundNumber}</span>
          <span className={late ? 'late' : undefined}>
            {o.settledAt
              ? `Paid ${formatDue(o.settledAt)}`
              : `${late ? 'Was due' : 'Due'} ${formatDue(o.dueAt)}`}
          </span>
        </span>
      </span>
      <span className="list-end">
        <Money value={o.totalDue} />
        <Icon name="chevronRight" className="chev" />
      </span>
    </Link>
  );
}

/** How a payment was proved. */
export const EVIDENCE: Record<string, string> = {
  PROVIDER_VERIFIED: 'Confirmed by the payment provider',
  PARTNER_VERIFIED: 'Confirmed by the partner bank',
  MUTUAL_ATTESTATION: 'Confirmed by both sides',
};

/** Rule codes as sentences a member would say. */
const PAYOUT_ORDER: Record<string, string> = {
  PREDETERMINED_ROTATION: 'Fixed before the start, in the order people joined',
  ORGANIZER_MANAGED: 'Set by the organizer; every member confirms it',
  MEMBER_AGREED: 'Agreed between the members; everyone confirms it',
  RANDOM_DRAW: 'Drawn at random, in the open; anyone can check the draw',
};
const COLLECTOR: Record<string, string> = {
  RECIPIENT_DIRECT: 'The member whose turn it is collects directly',
  ORGANIZER: 'The organizer collects and hands over the pot',
  PLATFORM: 'Collected through Digital Ekub',
  COMPANY: 'Run by Digital Ekub: members pay Digital Ekub, which pays out each round',
};
const KYC_LEVEL: Record<string, string> = {
  L0_PHONE: 'A confirmed phone number',
  L1_BASIC: 'A checked ID (basic)',
  L2_VERIFIED: 'A checked ID (full)',
};

/** The agreement members accept, as words. */
export function Agreement({ rules }: { rules: Rules }) {
  const a = rules.agreement as { text?: unknown; locale?: unknown; hash?: unknown };
  if (typeof a?.text !== 'string') return null;
  return (
    <blockquote className="agreement">
      {a.text}
      <footer>Agreement, rules version {rules.version}</footer>
    </blockquote>
  );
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
  const lateFee = rules.lateFee as { type?: string } | undefined;
  return (
    <>
      <Agreement rules={rules} />
      <dl className="fields">
        <div className="field">
          <dt>Each member pays</dt>
          <dd>
            <Money value={rules.contribution} /> · {frequencyText(rules.frequency).toLowerCase()}
          </dd>
        </div>
        {payoutPerRound && (
          <div className="field">
            <dt>Pot each round</dt>
            <dd>
              <Money value={payoutPerRound} />
            </dd>
          </div>
        )}
        <div className="field">
          <dt>Members and rounds</dt>
          <dd>
            Up to {rules.maxMembers} members · {rules.numberOfRounds} rounds
          </dd>
        </div>
        <div className="field">
          <dt>Starts</dt>
          <dd>{formatDay(rules.startDate)}</dd>
        </div>
        {deadline?.localTime && (
          <div className="field">
            <dt>Payment deadline</dt>
            <dd>
              {deadline.offsetDays ?? 0} day{deadline.offsetDays === 1 ? '' : 's'} into each round, by{' '}
              {deadline.localTime} · late after {rules.gracePeriodHours} more hours
            </dd>
          </div>
        )}
        <div className="field">
          <dt>Payout order</dt>
          <dd>{PAYOUT_ORDER[rules.payoutAllocationMethod] ?? humanizeCode(rules.payoutAllocationMethod)}</dd>
        </div>
        <div className="field">
          <dt>Who collects</dt>
          <dd>{COLLECTOR[rules.contributionCollector] ?? humanizeCode(rules.contributionCollector)}</dd>
        </div>
        <div className="field">
          <dt>Late fee</dt>
          <dd>{lateFee?.type === 'NONE' || !lateFee?.type ? 'None' : humanizeCode(lateFee.type)}</dd>
        </div>
        <div className="field">
          <dt>Members need</dt>
          <dd>
            {KYC_LEVEL[rules.minKycLevel] ?? humanizeCode(rules.minKycLevel)}
            {rules.requiresJoinApproval ? ' · organizer approves each request' : ''}
          </dd>
        </div>
      </dl>
      {rules.platformFees && <PlatformFees fees={rules.platformFees} />}
      <details className="all-rules">
        <summary>All rules</summary>
        <Value value={rules} />
      </details>
    </>
  );
}

type Fees = NonNullable<Rules['platformFees']>;

/** Company-run Ekubs: every charge Digital Ekub takes, with what it means for one full round. */
function PlatformFees({ fees }: { fees: Fees }) {
  const rows = [
    { name: 'Service fee, from each payout', item: fees.payoutServiceFee },
    { name: 'Guarantee fund, covers members who stop paying', item: fees.guaranteeFund },
    { name: 'Share of late fees', item: fees.lateFeeShare },
  ].filter((r) => r.item);
  return (
    <section className="platform-fees" aria-labelledby="fees-title">
      <h3 id="fees-title">What Digital Ekub charges</h3>
      {rows.length === 0 ? (
        <p>Nothing: no fees in this Ekub.</p>
      ) : (
        <dl className="fields">
          {rows.map((r) => (
            <div className="field" key={r.name}>
              <dt>{r.name}</dt>
              <dd>
                {r.item!.disclosure.en || r.item!.label}
                {r.item!.exampleAmount && (
                  <span className="muted">
                    {' '}
                    · <Money value={r.item!.exampleAmount} /> on one full round
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="muted">
        One full round: a pot of <Money value={fees.example.pot} />; the member whose turn it is receives{' '}
        <strong>
          <Money value={fees.example.youReceive} />
        </strong>
        .
      </p>
    </section>
  );
}
