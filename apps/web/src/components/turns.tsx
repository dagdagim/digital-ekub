'use client';

import { useState } from 'react';
import { ApiError } from '@digital-ekub/web-kit/client';
import { formatDue } from '@/components/ekub';
import { Card, Icon, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data, type GetPath } from '@/lib/api';
import { drawWaitingText, SWAP_REASON, TRUST_LEVEL, trustRecord } from '@/lib/turns';
import { useT, type T } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

type Group = Data<'/api/v1/ekubs/{id}'>;
type Swap = Data<'/api/v1/ekubs/{id}/swaps'>[number];
type Trust = Data<'/api/v1/ekubs/{id}/members'>[number]['trust'];

/** 4.5 → "4.5", 5 → "5". */
export const starsText = (stars: number) => (Number.isInteger(stars) ? String(stars) : stars.toFixed(1));

/** Five stars filled to the nearest half: gold on a sunken track. */
export function Stars({ value }: { value: number | null }) {
  const pct = value === null ? 0 : (Math.min(5, Math.max(0, value)) / 5) * 100;
  return (
    <span className="stars" aria-hidden="true">
      <span className="stars-track">★★★★★</span>
      <span className="stars-fill" style={{ width: `${pct}%` }}>
        ★★★★★
      </span>
    </span>
  );
}

/**
 * A member's payment record across all their Ekubs as five stars (up with each on-time payment,
 * down with each late or missed one), with the "Trusted payer" badge when they earned it.
 */
export function TrustBadge({ trust }: { trust: Trust }) {
  const t = useT();
  const record = trustRecord(trust, t);
  const stars = trust.stars ?? null;
  const label =
    stars === null
      ? `${t(TRUST_LEVEL.NEW!)}. ${record}`
      : `${t('{stars} out of 5 stars', { stars: starsText(stars) })}. ${record}`;
  return (
    <span className={`trust level-${trust.level.toLowerCase()}`} title={record} role="img" aria-label={label}>
      <Stars value={stars} />
      <b>{stars === null ? t('New') : starsText(stars)}</b>
      {trust.trustedPayer && (
        <span className="badge good">
          <Icon name="shield" /> {t('Trusted payer')}
        </span>
      )}
    </span>
  );
}

/**
 * RANDOM_DRAW Ekubs: the organizer holds the draw once every place is taken and confirmed. The
 * seed is published with every ticket so anyone can check that nobody chose the order.
 */
export function DrawCard({ g }: { g: Group }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/draws', { params: { id: g.id } });
  const hold = useCommand('post', '/api/v1/ekubs/{id}/draws', {
    invalidates: ['/api/v1/ekubs/{id}/draws', '/api/v1/ekubs/{id}', '/api/v1/ekubs/{id}/members'],
  });
  const d = q.data;
  if (!d || d.method !== 'RANDOM_DRAW') return null;
  const last = d.draws[0];
  return (
    <Card
      id="draw"
      title={t('The draw')}
      description={t('Who takes the pot in which round is drawn at random, in the open.')}
    >
      {last ? (
        <>
          <p className="hint">{t('Drawn {date}.', { date: formatDue(last.drawnAt) })}</p>
          <ol className="draw-result">
            {last.result
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((r) => (
                <li key={r.membershipId}>
                  <span className="round-no">{r.position}</span>
                  <span>{r.displayName}</span>
                  <code className="ticket" title={t("This member's ticket")}>
                    {r.ticket.slice(0, 12)}…
                  </code>
                </li>
              ))}
          </ol>
          <details className="all-rules">
            <summary>{t('Check it yourself')}</summary>
            <p>{d.howToCheck}</p>
            <p>
              {t('Seed:')} <code className="seed">{last.seed}</code>
            </p>
          </details>
        </>
      ) : d.canDraw ? (
        <>
          <p>{t('Everyone is in and confirmed. Hold the draw now: the order is final once drawn.')}</p>
          {hold.error && (
            <Notice tone="bad" role="alert">
              {errorText(hold.error)}
            </Notice>
          )}
          <button
            type="button"
            className={`primary ${hold.isPending ? 'busy' : ''}`}
            disabled={hold.isPending}
            onClick={() => hold.mutate({ params: { id: g.id } })}
          >
            {t('Hold the draw')}
          </button>
        </>
      ) : (
        <p className="hint">{drawWaitingText(d.waitingFor, t)}</p>
      )}
    </Card>
  );
}

const SWAP_STATUS: Record<Swap['status'], string> = {
  AWAITING_MEMBER: msg('Waiting for an answer'),
  AWAITING_APPROVAL: msg('Waiting for approval'),
  APPROVED: msg('Turns traded'),
  DECLINED: msg('Declined'),
  REJECTED: msg('Not approved'),
  CANCELLED: msg('Withdrawn'),
  EXPIRED: msg('Expired'),
};

export function swapError(e: unknown, t: T): string {
  if (e instanceof ApiError && e.problem.code === 'SWAP_NOT_ALLOWED') {
    const reason = e.problem.reason;
    if (typeof reason === 'string' && SWAP_REASON[reason]) return t(SWAP_REASON[reason]);
  }
  return errorText(e);
}

/**
 * Trading turns: a member with a later turn asks one with an earlier turn; if they agree, the
 * organizer (or staff, for a company Ekub) approves.
 */
export function SwapsCard({ g }: { g: Group }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/swaps', { params: { id: g.id } });
  const members = useApi('/api/v1/ekubs/{id}/members', { params: { id: g.id } });
  const [asking, setAsking] = useState(false);
  const mine = g.myMembership?.position ?? null;
  const organizer = g.myMembership?.role === 'ORGANIZER';
  const open = (q.data ?? []).filter(
    (s) => s.status === 'AWAITING_MEMBER' || s.status === 'AWAITING_APPROVAL',
  );
  const past = (q.data ?? []).filter((s) => !open.includes(s)).slice(0, 5);
  const earlier = (members.data ?? []).filter(
    (m) => m.position !== null && mine !== null && m.position < mine,
  );
  if (!['RECRUITING', 'READY', 'ACTIVE'].includes(g.status) && !q.data?.length) return null;
  return (
    <Card
      id="swaps"
      title={t('Trade turns')}
      description={t(
        'Need the pot sooner? Ask a member with an earlier turn. If they agree, the organizer approves.',
      )}
    >
      {open.length > 0 && (
        <ul className="swap-list">
          {open.map((s) => (
            <SwapRow key={s.id} s={s} organizer={organizer} />
          ))}
        </ul>
      )}
      {mine !== null &&
        earlier.length > 0 &&
        (asking ? (
          <AskSwap groupId={g.id} options={earlier} onDone={() => setAsking(false)} />
        ) : (
          <button type="button" className="small" onClick={() => setAsking(true)}>
            {t('Ask for an earlier turn')}
          </button>
        ))}
      {mine === 1 && <p className="hint">{t('You have the first turn.')}</p>}
      {past.length > 0 && (
        <details className="all-rules">
          <summary>{t('Earlier requests')}</summary>
          <ul className="swap-list">
            {past.map((s) => (
              <SwapRow key={s.id} s={s} organizer={false} />
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

const SWAP_REFRESH: GetPath[] = [
  '/api/v1/ekubs/{id}/swaps',
  '/api/v1/ekubs/{id}/members',
  '/api/v1/ekubs/{id}',
  '/api/v1/ekubs/{id}/rounds',
];

function SwapRow({ s, organizer }: { s: Swap; organizer: boolean }) {
  const t = useT();
  const respond = useCommand('post', '/api/v1/swaps/{id}/respond', { invalidates: SWAP_REFRESH });
  const cancel = useCommand('post', '/api/v1/swaps/{id}/cancel', { invalidates: SWAP_REFRESH });
  const decide = useCommand('post', '/api/v1/swaps/{id}/decision', { invalidates: SWAP_REFRESH });
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const error = respond.error ?? cancel.error ?? decide.error;
  const busy = respond.isPending || cancel.isPending || decide.isPending;
  const params = { id: s.id };
  return (
    <li>
      <div>
        <strong>{s.requester.displayName}</strong> ({t('turn {n}', { n: s.requester.position })}) {t('asks')}{' '}
        <strong>{s.counterpart.displayName}</strong> ({t('turn {n}', { n: s.counterpart.position })})
      </div>
      <div className="hint">
        {t(SWAP_STATUS[s.status])}
        {s.status === 'AWAITING_MEMBER' || s.status === 'AWAITING_APPROVAL'
          ? ` · ${t('until {date}', { date: formatDue(s.expiresAt) })}`
          : ''}
        {s.note && ` · “${s.note}”`}
        {s.decisionNote && ` · ${s.decisionNote}`}
      </div>
      <div className="row-links">
        {s.status === 'AWAITING_MEMBER' && s.youAre === 'COUNTERPART' && (
          <>
            <button
              type="button"
              className="small primary"
              disabled={busy}
              onClick={() => respond.mutate({ params, body: { accept: true } })}
            >
              {t('Agree to trade')}
            </button>
            <button
              type="button"
              className="small"
              disabled={busy}
              onClick={() => respond.mutate({ params, body: { accept: false } })}
            >
              {t('No, keep my turn')}
            </button>
          </>
        )}
        {s.status === 'AWAITING_MEMBER' && s.youAre === 'REQUESTER' && (
          <button type="button" className="link" disabled={busy} onClick={() => cancel.mutate({ params })}>
            {t('Withdraw my request')}
          </button>
        )}
        {s.status === 'AWAITING_APPROVAL' && organizer && s.approver === 'ORGANIZER' && !rejecting && (
          <>
            <button
              type="button"
              className="small primary"
              disabled={busy}
              onClick={() => decide.mutate({ params, body: { decision: 'APPROVE' } })}
            >
              {t('Approve')}
            </button>
            <button type="button" className="small" disabled={busy} onClick={() => setRejecting(true)}>
              {t('Don’t approve')}
            </button>
          </>
        )}
      </div>
      {rejecting && (
        <form
          className="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim().length >= 3)
              decide.mutate({ params, body: { decision: 'REJECT', note: note.trim() } });
          }}
        >
          <div className="field">
            <label htmlFor={`swap-note-${s.id}`}>{t('Why not? Both members see this.')}</label>
            <input
              id={`swap-note-${s.id}`}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="form-actions">
            <button type="submit" className="small primary" disabled={note.trim().length < 3 || busy}>
              {t('Send')}
            </button>
            <button type="button" className="small" onClick={() => setRejecting(false)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      )}
      {error && <span className="field-error">{swapError(error, t)}</span>}
    </li>
  );
}

function AskSwap({
  groupId,
  options,
  onDone,
}: {
  groupId: string;
  options: Array<{ membershipId: string; displayName: string; position: number | null }>;
  onDone: () => void;
}) {
  const t = useT();
  const [who, setWho] = useState(options[0]?.membershipId ?? '');
  const [note, setNote] = useState('');
  const ask = useCommand('post', '/api/v1/ekubs/{id}/swaps', {
    invalidates: ['/api/v1/ekubs/{id}/swaps'],
    onSuccess: onDone,
  });
  return (
    <form
      className="stack tight"
      onSubmit={(e) => {
        e.preventDefault();
        if (who)
          ask.mutate({
            params: { id: groupId },
            body: { counterpartMembershipId: who, ...(note.trim() ? { note: note.trim() } : {}) },
          });
      }}
    >
      <div className="field">
        <label htmlFor="swap-who">{t('Whose turn you would like')}</label>
        <select id="swap-who" value={who} onChange={(e) => setWho(e.target.value)}>
          {options
            .slice()
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
            .map((m) => (
              <option key={m.membershipId} value={m.membershipId}>
                {t('Turn {n}: {name}', { n: m.position ?? '', name: m.displayName })}
              </option>
            ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="swap-note">{t('A word to them (optional)')}</label>
        <input
          id="swap-note"
          maxLength={500}
          placeholder={t('School fees are due earlier for me')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {ask.error && (
        <Notice tone="bad" role="alert">
          {swapError(ask.error, t)}
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${ask.isPending ? 'busy' : ''}`}
          disabled={!who || ask.isPending}
        >
          {t('Ask them')}
        </button>
        <button type="button" onClick={onDone}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
