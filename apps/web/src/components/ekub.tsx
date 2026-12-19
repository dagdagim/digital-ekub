'use client';

import Link from 'next/link';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { Icon, Money, StatusBadge, Value } from '@digital-ekub/web-kit/ui';
import type { Data } from '@/lib/api';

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

/** One Ekub in a list: name, state, how full it is and what a round costs. */
export function EkubRow({ g }: { g: Ekub }) {
  const role = g.myMembership?.role;
  return (
    <Link href={`/ekubs/${g.id}`} className="list-row ekub-row">
      <span className="lead-icon accent">
        <Icon name="circle" />
      </span>
      <span className="list-main">
        <span className="list-title">{g.name}</span>
        <span className="list-meta">
          <StatusBadge value={g.status} />
          <span>{frequencyText(g.frequency)}</span>
          {role && role !== 'MEMBER' && <span>{humanizeCode(role)}</span>}
        </span>
      </span>
      <span className="ekub-members">
        <span>
          {g.memberCount} of {g.maxMembers} members
        </span>
        <progress className="meter" value={g.memberCount} max={Math.max(g.maxMembers, 1)}>
          {g.memberCount} of {g.maxMembers}
        </progress>
      </span>
      <span className="list-end">
        <span className="ekub-amount">
          <Money value={g.contribution} />
          <small>per round</small>
        </span>
        <Icon name="chevronRight" className="chev" />
      </span>
    </Link>
  );
}

/** One payment owed: which Ekub and round, when, how much. */
export function ObligationRow({ o }: { o: Obligation }) {
  const late = o.status === 'OVERDUE' || o.isLate;
  return (
    <Link href={`/contributions/${o.id}`} className="list-row">
      <span className={`lead-icon ${late ? 'bad' : o.status === 'DUE' ? 'warn' : ''}`}>
        <Icon name={late ? 'alert' : 'calendar'} />
      </span>
      <span className="list-main">
        <span className="list-title">{o.group.name}</span>
        <span className="list-meta">
          <span>Round {o.roundNumber}</span>
          <span className={late ? 'late' : undefined}>
            {late ? 'Was due' : 'Due'} {formatDue(o.dueAt)}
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
              {deadline.localTime} · {rules.gracePeriodHours} h grace
            </dd>
          </div>
        )}
        <div className="field">
          <dt>Payout order</dt>
          <dd>{humanizeCode(rules.payoutAllocationMethod)}</dd>
        </div>
        <div className="field">
          <dt>Who collects</dt>
          <dd>{humanizeCode(rules.contributionCollector)}</dd>
        </div>
        <div className="field">
          <dt>Late fee</dt>
          <dd>{lateFee?.type === 'NONE' || !lateFee?.type ? 'None' : humanizeCode(lateFee.type)}</dd>
        </div>
        <div className="field">
          <dt>Members must be</dt>
          <dd>
            Verified at {humanizeCode(rules.minKycLevel)}
            {rules.requiresJoinApproval ? ' · organizer approves each request' : ''}
          </dd>
        </div>
      </dl>
      <details className="all-rules">
        <summary>All rules</summary>
        <Value value={rules} />
      </details>
    </>
  );
}
