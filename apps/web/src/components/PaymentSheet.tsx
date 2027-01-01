'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '@digital-ekub/web-kit/format';
import { formatDue } from '@/components/ekub';
import { confirmedByText } from '@/components/MoneyRecord';
import { paymentOfRound } from '@/lib/cadence';
import { sheetCsv } from '@/lib/sheet-csv';
import { Icon } from '@/components/ui';
import { type Data } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

type Sheet = Data<'/api/v1/ekubs/{id}/payment-sheet'>;
type Cell = Sheet['cells'][number];
type Round = Sheet['rounds'][number];
type Member = Sheet['members'][number];
type State = Cell['state'];

export const STATE_TEXT: Record<State, string> = {
  PAID: msg('Paid'),
  CHECKING: msg('Being checked'),
  LATE: msg('Late'),
  DUE: msg('Not paid'),
  UPCOMING: msg('Not due yet'),
  EXCUSED: msg('Excused'),
  REJECTED: msg('Not received'),
};

/** What the status filter offers; "not paid" covers both due and late boxes. */
const FILTERS = [
  { key: 'ALL', label: msg('Every status'), states: null },
  { key: 'PAID', label: msg('Paid'), states: ['PAID'] },
  { key: 'CHECKING', label: msg('Being checked'), states: ['CHECKING'] },
  { key: 'LATE', label: msg('Late'), states: ['LATE', 'REJECTED'] },
  { key: 'UNPAID', label: msg('Not paid'), states: ['DUE', 'LATE', 'REJECTED'] },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

const NOW_WORD: Record<string, string> = {
  DAILY: msg('Today'),
  WEEKLY: msg('This week'),
  BIWEEKLY: msg('These two weeks'),
  MONTHLY: msg('This month'),
};

const SHORT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Africa/Addis_Ababa',
});
const SHORT_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Africa/Addis_Ababa',
});
const CSV_DATE = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Africa/Addis_Ababa',
});

const key = (m: string, r: number, i = 1) => `${m}:${r}:${i}`;

/** A pen tick, drawn rather than shown, so a box turning green reads like a mark in a book. */
function Tick() {
  return (
    <svg className="sheet-tick" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3.5 10.5 L8 15 L16.5 5" pathLength={1} />
    </svg>
  );
}

function Mark({ state }: { state: State }) {
  if (state === 'PAID') return <Tick />;
  if (state === 'CHECKING') return <Icon name="clock" size={14} />;
  if (state === 'LATE' || state === 'REJECTED') return <Icon name="alert" size={14} />;
  return null;
}

function Box({
  c,
  round,
  ticks,
  fresh,
  dim,
  onOpen,
  payment,
}: {
  c: Cell | undefined;
  round: Round;
  ticks: boolean;
  fresh: boolean;
  dim: boolean;
  onOpen: (c: Cell) => void;
  /** Several payments a round: "Week 2 of 4", and whether this box starts its round. */
  payment?: { words: string; first: boolean };
}) {
  const t = useT();
  const split = payment?.first ? ' is-round-start' : '';
  if (!c) return <td className={`sheet-cell is-none${split}`} />;
  const state = c.state.toLowerCase();
  const label = `${t(STATE_TEXT[c.state])}, ${t('Round {n}', { n: round.roundNumber })}${payment ? `, ${payment.words}` : ''}`;
  return (
    <td className={`sheet-cell is-${state}${fresh ? ' is-fresh' : ''}${dim ? ' is-dim' : ''}${split}`}>
      <button type="button" onClick={() => onOpen(c)} aria-label={label} title={label}>
        <span className="sheet-cell-top">
          <Mark state={c.state} />
          {!ticks && (
            <span className="num">
              {c.amount ? formatMoney(c.amount).replace(' ETB', '') : c.state === 'UPCOMING' ? '' : '—'}
            </span>
          )}
        </span>
        {!ticks && (
          <>
            {c.paidAt && <span className="sheet-cell-line">{SHORT_TIME.format(new Date(c.paidAt))}</span>}
            {c.externalReference && (
              <span className="sheet-cell-line num sheet-cell-ref">{c.externalReference.toUpperCase()}</span>
            )}
            {c.state === 'PAID' && c.confirmedBy && (
              <span className="sheet-cell-line sheet-cell-by">
                {c.confirmedBy.role === 'OWN_SHARE'
                  ? t('Own share')
                  : c.confirmedBy.role === 'PLATFORM'
                    ? t('Staff')
                    : (c.confirmedBy.displayName ?? '')}
                {c.hasEvidence && <Icon name="file" size={11} />}
              </span>
            )}
            {c.state !== 'PAID' && c.state !== 'UPCOMING' && (
              <span className="sheet-cell-line sheet-cell-state">{t(STATE_TEXT[c.state])}</span>
            )}
          </>
        )}
      </button>
    </td>
  );
}

function Details({
  c,
  member,
  round,
  onClose,
  payment,
}: {
  c: Cell | null;
  member?: Member;
  round?: Round;
  onClose: () => void;
  payment?: string;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (c && !d.open) d.showModal();
    if (!c && d.open) d.close();
  }, [c]);
  const by = c?.state === 'PAID' ? confirmedByText(c.confirmedBy, t) : null;
  return (
    <dialog ref={ref} className="sheet-detail" onClose={onClose} aria-labelledby="sheet-detail-title">
      {c && member && round && (
        <>
          <header className={`sheet-detail-head is-${c.state.toLowerCase()}`}>
            <span className="sheet-detail-mark">
              <Mark state={c.state} />
            </span>
            <div>
              <h2 id="sheet-detail-title">{member.displayName}</h2>
              <p>
                {t('Round {n}', { n: round.roundNumber })}
                {payment ? `, ${payment}` : ''}, {t(STATE_TEXT[c.state])}
              </p>
            </div>
            <button type="button" className="icon-button" onClick={onClose} aria-label={t('Close')}>
              <Icon name="x" />
            </button>
          </header>
          <dl className="sheet-detail-facts">
            <dt>{t('To pay')}</dt>
            <dd className="num">{formatMoney(c.amountDue)}</dd>
            <dt>{t('Pay by')}</dt>
            <dd>{formatDue(payment ? c.dueAt : round.graceEndsAt)}</dd>
            {c.amount && (
              <>
                <dt>{t('Paid')}</dt>
                <dd className="num">{formatMoney(c.amount)}</dd>
              </>
            )}
            {c.paidAt && (
              <>
                <dt>{t('Sent on')}</dt>
                <dd>{formatDue(c.paidAt)}</dd>
              </>
            )}
            {c.externalReference && (
              <>
                <dt>{t('Transaction ID')}</dt>
                <dd className="num">{c.externalReference.toUpperCase()}</dd>
              </>
            )}
            {by && (
              <>
                <dt>{t('Checked')}</dt>
                <dd>
                  {by}
                  {c.confirmedAt && <span className="muted"> {formatDue(c.confirmedAt)}</span>}
                </dd>
              </>
            )}
            {c.rejectionReason && (
              <>
                <dt>{t('Reason')}</dt>
                <dd>{c.rejectionReason}</dd>
              </>
            )}
          </dl>
          {c.hasEvidence && c.contributionId && (
            <a
              className="button"
              href={`/bff/api/v1/contribution-records/${c.contributionId}/evidence`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="file" /> {t('Open the screenshot')}
            </a>
          )}
        </>
      )}
    </dialog>
  );
}

/**
 * The organizer's book: a row per member, a box per round for the Ekub's whole life. A box ticks
 * and turns green by itself once the payment is confirmed; the round being paid now stands out.
 */
export function PaymentSheet({ d }: { d: Sheet }) {
  const t = useT();
  const [round, setRound] = useState<number | 'ALL'>('ALL');
  const [who, setWho] = useState('');
  const [status, setStatus] = useState<FilterKey>('ALL');
  const [ticks, setTicks] = useState(false);
  const [open, setOpen] = useState<Cell | null>(null);

  // Members may pay several times before one pot goes out: a box per payment under each round.
  const k = d.group.paymentsPerRound ?? 1;
  const split = k > 1;
  const at = useMemo(
    () => new Map(d.cells.map((c) => [key(c.membershipId, c.roundNumber, c.installmentNumber), c])),
    [d.cells],
  );
  const payWords = (i: number) => t(...paymentOfRound(d.group.frequency, i, k));
  // The payment being collected now: the latest of this round's payments that has opened.
  const nowPayment = split
    ? Math.max(
        1,
        ...d.cells
          .filter((c) => c.roundNumber === d.currentRound && c.state !== 'UPCOMING')
          .map((c) => c.installmentNumber),
      )
    : 1;
  const payments = Array.from({ length: k }, (_, i) => i + 1);

  // Boxes that turned green since the last refresh get drawn in; on the first look, today's column.
  // (Unchanged data keeps the same cells array, so this only runs when something changed.)
  const seen = useRef<Map<string, State> | null>(null);
  const fresh = useMemo(() => {
    const out = new Set<string>();
    const before = seen.current;
    for (const c of d.cells) {
      const id = key(c.membershipId, c.roundNumber, c.installmentNumber);
      if (c.state !== 'PAID') continue;
      if (before ? before.get(id) !== 'PAID' : c.roundNumber === d.currentRound) out.add(id);
    }
    return out;
  }, [d.cells, d.currentRound]);
  useEffect(() => {
    seen.current = new Map(
      d.cells.map((c) => [key(c.membershipId, c.roundNumber, c.installmentNumber), c.state]),
    );
  }, [d.cells]);

  const states = FILTERS.find((f) => f.key === status)?.states ?? null;
  const rounds = round === 'ALL' ? d.rounds : d.rounds.filter((r) => r.roundNumber === round);
  const needle = who.trim().toLowerCase();
  const members = d.members.filter((m) => {
    if (needle && !m.displayName.toLowerCase().includes(needle)) return false;
    if (!states) return true;
    return rounds.some((r) =>
      payments.some((i) => {
        const c = at.get(key(m.membershipId, r.roundNumber, i));
        return c && (states as readonly string[]).includes(c.state);
      }),
    );
  });

  const now = d.rounds.find((r) => r.roundNumber === d.currentRound);
  const nowCells = now
    ? d.cells.filter((c) => c.roundNumber === now.roundNumber && c.installmentNumber === nowPayment)
    : [];
  const nowDue = split ? (nowCells[0]?.dueAt ?? now?.dueAt) : now?.dueAt;
  const count = (s: State[]) => nowCells.filter((c) => s.includes(c.state)).length;
  const nowWord = t(NOW_WORD[d.group.frequency] ?? 'Now');

  // Keep today's column in view when the sheet opens.
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !scroller.current) return;
    // Past the sticky names column, with last round still showing to its left.
    const box = scroller.current;
    const th = box.querySelector<HTMLElement>('th.is-now');
    const before = th?.previousElementSibling as HTMLElement | null | undefined;
    const names = box.querySelector<HTMLElement>('th.sheet-corner');
    const from = before && before !== names ? before : th;
    if (from && names) {
      const left = from.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
      box.scrollLeft = Math.max(0, left - names.offsetWidth);
    }
    placed.current = true;
  }, [d]);

  function download() {
    const csv = sheetCsv(
      rounds,
      members,
      d.cells,
      {
        member: t('Member'),
        turn: t('Turn'),
        round: (n, due) => t('Round {n}, pay by {date}', { n, date: due }),
        payment: (n, i, due) =>
          t('Round {n}, {payment}, pay by {date}', { n, payment: payWords(i), date: due }),
        state: (s) => t(STATE_TEXT[s as State] ?? s),
        id: t('ID'),
        by: (name) => t('checked by {name}', { name }),
        confirmed: t('Confirmed'),
        date: (iso) => CSV_DATE.format(new Date(iso)),
      },
      k,
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${d.group.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'ekub'}-payments.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const member = open ? d.members.find((m) => m.membershipId === open.membershipId) : undefined;
  const openRound = open ? d.rounds.find((r) => r.roundNumber === open.roundNumber) : undefined;

  return (
    <div className="sheet-page">
      {now && (
        <section className="sheet-now" aria-label={nowWord}>
          <div className="sheet-now-head">
            <p className="sheet-now-when">
              {nowWord}, {t('round {n} of {total}', { n: now.roundNumber, total: d.rounds.length })}
              {split && <> · {payWords(nowPayment)}</>}
            </p>
            <h2>{t('Pay by {date}', { date: formatDue(nowDue ?? now.dueAt) })}</h2>
            {now.receiver && (
              <p className="sheet-now-pot">{t('The pot goes to {name}', { name: now.receiver })}</p>
            )}
          </div>
          <ul className="sheet-now-counts">
            <li className="is-paid">
              <strong className="num">{count(['PAID'])}</strong> {t('paid')}
            </li>
            <li className="is-checking">
              <strong className="num">{count(['CHECKING'])}</strong> {t('being checked')}
            </li>
            <li className="is-late">
              <strong className="num">{count(['LATE', 'REJECTED'])}</strong> {t('late')}
            </li>
            <li className="is-due">
              <strong className="num">{count(['DUE'])}</strong> {t('not paid yet')}
            </li>
          </ul>
          <p className="sheet-now-sum num">
            {formatMoney(now.confirmed)} <span>/ {formatMoney(now.expected)}</span>
          </p>
        </section>
      )}

      <div className="sheet-tools" role="group" aria-label={t('Filter the table')}>
        <label>
          <span>{t('Round')}</span>
          <select
            value={String(round)}
            onChange={(e) => setRound(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
          >
            <option value="ALL">{t('Every round')}</option>
            {d.rounds.map((r) => (
              <option key={r.roundNumber} value={r.roundNumber}>
                {t('Round {n}', { n: r.roundNumber })}
                {r.roundNumber === d.currentRound ? ` (${nowWord})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t('Member')}</span>
          <input type="search" value={who} onChange={(e) => setWho(e.target.value)} placeholder={t('Name')} />
        </label>
        <label>
          <span>{t('Status')}</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as FilterKey)}>
            {FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {t(f.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="sheet-toggle">
          <input type="checkbox" checked={ticks} onChange={(e) => setTicks(e.target.checked)} />
          <span>{t('Ticks only')}</span>
        </label>
        <button type="button" className="sheet-download" onClick={download}>
          <Icon name="file" /> {t('Download for Excel')}
        </button>
      </div>

      <div
        className={`sheet-scroll${ticks ? ' is-ticks' : ''}`}
        ref={scroller}
        tabIndex={0}
        aria-label={t('Payment table')}
      >
        <table className={`sheet${split ? ' is-split' : ''}`}>
          <thead>
            <tr>
              <th scope="col" className="sheet-corner" rowSpan={split ? 2 : undefined}>
                {t('Member')}
              </th>
              {rounds.map((r) => (
                <th
                  key={r.roundNumber}
                  scope="col"
                  colSpan={split ? k : undefined}
                  className={`sheet-round${r.roundNumber === d.currentRound ? ' is-now' : ''}${r.status === 'COMPLETED' ? ' is-done' : ''}`}
                >
                  {r.roundNumber === d.currentRound && <span className="sheet-now-flag">{nowWord}</span>}
                  <span className="sheet-round-no">{r.roundNumber}</span>
                  <span className="sheet-round-due">{SHORT.format(new Date(r.dueAt))}</span>
                  {r.receiver && <span className="sheet-round-pot">{r.receiver}</span>}
                </th>
              ))}
            </tr>
            {split && (
              <tr>
                {rounds.flatMap((r) =>
                  payments.map((i) => {
                    const due = d.cells.find(
                      (c) => c.roundNumber === r.roundNumber && c.installmentNumber === i,
                    )?.dueAt;
                    const live = r.roundNumber === d.currentRound && i === nowPayment;
                    return (
                      <th
                        key={`${r.roundNumber}-${i}`}
                        scope="col"
                        title={payWords(i)}
                        className={`sheet-pay${live ? ' is-now' : ''}${i === 1 ? ' is-round-start' : ''}`}
                      >
                        <span className="sheet-pay-no">{payWords(i)}</span>
                        {due && <span className="sheet-round-due">{SHORT.format(new Date(due))}</span>}
                      </th>
                    );
                  }),
                )}
              </tr>
            )}
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.membershipId}>
                <th scope="row" className="sheet-name">
                  {m.position !== null && <span className="sheet-pos num">{m.position}</span>}
                  <span>{m.displayName}</span>
                </th>
                {rounds.flatMap((r) =>
                  payments.map((i) => {
                    const id = key(m.membershipId, r.roundNumber, i);
                    const c = at.get(id);
                    return (
                      <Box
                        key={`${r.roundNumber}-${i}`}
                        c={c}
                        round={r}
                        ticks={ticks}
                        fresh={fresh.has(id)}
                        dim={Boolean(states && c && !(states as readonly string[]).includes(c.state))}
                        onOpen={setOpen}
                        payment={split ? { words: payWords(i), first: i === 1 } : undefined}
                      />
                    );
                  }),
                )}
              </tr>
            ))}
            {members.length === 0 && (
              <tr>
                <td className="sheet-empty" colSpan={rounds.length * k + 1}>
                  {t('Nobody matches these filters.')}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="sheet-name">
                {t('Confirmed')}
              </th>
              {rounds.map((r) => {
                const full = r.confirmed.amount === r.expected.amount && r.expected.amount !== '0.00';
                return (
                  <td
                    key={r.roundNumber}
                    colSpan={split ? k : undefined}
                    className={`sheet-total${full ? ' is-full' : ''}${r.roundNumber === d.currentRound ? ' is-now' : ''}`}
                  >
                    <span className="num">{formatMoney(r.confirmed).replace(' ETB', '')}</span>
                    <span className="num">/ {formatMoney(r.expected).replace(' ETB', '')}</span>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      <ul className="sheet-legend" aria-label={t('What the boxes mean')}>
        <li className="is-paid">
          <i /> {t('Paid and confirmed')}
        </li>
        <li className="is-checking">
          <i /> {t('Sent, being checked')}
        </li>
        <li className="is-late">
          <i /> {t('Late or not received')}
        </li>
        <li className="is-due">
          <i /> {t('Not paid')}
        </li>
        <li className="is-upcoming">
          <i /> {t('Not due yet')}
        </li>
      </ul>
      <p className="hint">
        {t(
          'Amounts are in ETB. A box turns green by itself when you answer Yes to "Did this money reach you?".',
        )}
      </p>

      <Details
        c={open}
        member={member}
        round={openRound}
        onClose={() => setOpen(null)}
        payment={split && open ? payWords(open.installmentNumber) : undefined}
      />
    </div>
  );
}
