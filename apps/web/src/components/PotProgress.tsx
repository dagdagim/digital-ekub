'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatMoney } from '@digital-ekub/web-kit/format';
import { Icon } from '@/components/ui';
import { useApi, type Data } from '@/lib/api';
import { fullTitle, paymentOfRound } from '@/lib/cadence';
import { useLocale, useT } from '@/i18n/I18n';
import type { Locale } from '@/i18n/locale';
import { msg, translate } from '@/i18n/translate';

type RoundRow = Data<'/api/v1/ekubs/{id}/rounds'>[number];

/** Rounds whose money is being collected or handed over: the one the pot display follows. */
const LIVE = ['COLLECTING', 'OVERDUE', 'COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS'];
const ALL_IN = ['COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS'];

const STATE: Record<string, { label: string; icon: 'check' | 'clock' | 'alert' | 'circle' }> = {
  PAID: { label: msg('Paid'), icon: 'check' },
  EXCUSED: { label: msg('Paid'), icon: 'check' },
  CHECKING: { label: msg('Being checked'), icon: 'clock' },
  LATE: { label: msg('Late'), icon: 'alert' },
  DUE: { label: msg('To pay'), icon: 'circle' },
  UPCOMING: { label: msg('To pay'), icon: 'circle' },
};

export { fullTitle } from '@/lib/cadence';

const WEEKDAYS = [
  msg('Sunday'),
  msg('Monday'),
  msg('Tuesday'),
  msg('Wednesday'),
  msg('Thursday'),
  msg('Friday'),
  msg('Saturday'),
];

const SPEECH_LANG: Record<Locale, string> = { en: 'en', am: 'am', om: 'om' };

/**
 * Says the words aloud, in the page's language when the device has a voice for it, otherwise in
 * English. Returns false when the browser cannot speak.
 */
function say(text: string, english: string, locale: Locale): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  const own = voices.find((v) => v.lang.toLowerCase().startsWith(SPEECH_LANG[locale]));
  const english_ = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  const u = new SpeechSynthesisUtterance(own || locale === 'en' ? text : english);
  const voice = own ?? english_;
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (locale === 'en' ? 'en-US' : `${locale}-ET`);
  u.rate = 0.95;
  synth.cancel();
  synth.speak(u);
  return true;
}

const R = 52;
const CIRCUMFERENCE = 2 * Math.PI * R;

/**
 * This round's pot filling up: how much is in, of how much, and who has paid. The ring fills once
 * when the page opens; the names say who is paid, being checked, late or still to pay. When the
 * last payment is confirmed the card turns to the pot's yellow, the ring closes, a few coins drop
 * in and it says once, aloud, "This week's pot is full".
 */
export function PotProgress({ groupId, frequency }: { groupId: string; frequency?: string }) {
  const t = useT();
  const locale = useLocale();
  const rounds = useApi('/api/v1/ekubs/{id}/rounds', { params: { id: groupId } });
  const round: RoundRow | undefined = rounds.data?.find((r) => LIVE.includes(r.status));
  const detail = useApi('/api/v1/rounds/{id}', { params: { id: round?.id ?? '' } }, { enabled: !!round });
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (!round) return;
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, [round]);

  const allIn = !!round && ALL_IN.includes(round.status);
  // Several payments a round: the pot fills over the payout cycle ("This month's pot is full").
  const k = round?.paymentsPerRound ?? 1;
  const title = fullTitle(frequency, k);
  const speak = useCallback(() => say(t(title), translate('en', title), locale), [t, title, locale]);

  // Said aloud once per round and browser, when the full pot first shows.
  const spoken = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!allIn || !round || spoken.current) return;
    spoken.current = true;
    const key = `ekub-pot-full:${round.id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      return;
    }
    // After the ring has closed, so the words land with the moment.
    // A refetch of the rounds must not cancel it, so only leaving the page does (above).
    timer.current = window.setTimeout(() => speak(), 1400);
  }, [allIn, round, speak]);

  if (!round) return null;

  const total = Number(round.expectedPool.amount);
  const inPot = Number(round.collected.amount);
  const share = allIn ? 1 : total > 0 ? Math.min(1, inPot / total) : 0;
  const all = detail.data?.obligations ?? [];
  // With several payments a round, the names follow the payment that is open now.
  const current = round.currentPayment ?? 1;
  const people = k > 1 ? all.filter((p) => p.installmentNumber === current) : all;
  const steps =
    k > 1
      ? Array.from({ length: k }, (_, i) => {
          const mine = all.filter((p) => p.installmentNumber === i + 1);
          const done = mine.length > 0 && mine.every((p) => p.state === 'PAID' || p.state === 'EXCUSED');
          return { n: i + 1, done, now: !done && i + 1 === current };
        })
      : [];
  const paid = round.states.paid;
  const count = round.settledCount + round.outstandingCount;
  const receiver = round.recipient?.displayName ?? null;

  return (
    <div className={`pot-live ${allIn ? 'is-full' : ''}`} aria-labelledby="pot-live-title">
      <div className="pot-ring-wrap">
        <svg
          className="pot-ring"
          viewBox="0 0 120 120"
          role="img"
          aria-label={t('{n} of {total} paid', { n: paid, total: count })}
        >
          <circle className="pot-ring-track" cx="60" cy="60" r={R} />
          <circle
            className="pot-ring-fill"
            cx="60"
            cy="60"
            r={R}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={filled ? CIRCUMFERENCE * (1 - share) : CIRCUMFERENCE}
          />
          {allIn ? (
            <path className="pot-ring-tick" d="M42 61 l12 12 l24 -26" pathLength={1} />
          ) : (
            <>
              <text x="60" y="56" textAnchor="middle" className="pot-ring-big">
                {paid}/{count}
              </text>
              <text x="60" y="76" textAnchor="middle" className="pot-ring-small">
                {t('paid')}
              </text>
            </>
          )}
        </svg>
        {allIn && (
          <span className="pot-coins" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <i key={i} style={{ ['--i' as string]: i }} />
            ))}
          </span>
        )}
      </div>
      <div className="pot-live-main">
        {allIn ? (
          <>
            {frequency === 'DAILY' && k === 1 && (
              <p className="pot-full-day">{t(WEEKDAYS[new Date().getDay()]!)}</p>
            )}
            <h3 id="pot-live-title" className="pot-full-title">
              {t(title)}
            </h3>
            <p className="pot-live-sum">
              <strong className="num">{formatMoney(round.collected)}</strong>{' '}
              <span>{t('{n} of {total} paid', { n: count, total: count })}</span>
            </p>
            <p className="pot-live-next">
              {receiver
                ? t('Everyone has paid. The pot goes to {name} now.', { name: receiver })
                : t('Everyone has paid.')}
            </p>
            <button type="button" className="pot-hear" onClick={() => speak()}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
                <path
                  d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              {t('Hear it again')}
            </button>
          </>
        ) : (
          <>
            <h3 id="pot-live-title">{t('Round {n} pot', { n: round.roundNumber })}</h3>
            {k > 1 && (
              <div className="pot-cycle">
                <span className="pot-cycle-now">{t(...paymentOfRound(frequency ?? '', current, k))}</span>
                <ol className="pot-steps" aria-hidden="true">
                  {steps.map((s) => (
                    <li key={s.n} className={s.done ? 'is-done' : s.now ? 'is-now' : undefined} />
                  ))}
                </ol>
              </div>
            )}
            <p className="pot-live-sum">
              <strong className="num">{formatMoney(round.collected)}</strong>{' '}
              <span>{t('of {total} collected', { total: formatMoney(round.expectedPool) })}</span>
            </p>
            <p className="pot-live-next">
              {receiver ? t('{name} receives this round.', { name: receiver }) : t('Receiver not set yet')}
            </p>
          </>
        )}
        {people.length > 0 && (
          <ul className="pot-people" aria-label={t('Who has paid')}>
            {people.map((p) => {
              const s = STATE[p.state ?? 'DUE'] ?? STATE.DUE!;
              return (
                <li key={p.membershipId} className={`is-${(p.state ?? 'DUE').toLowerCase()}`}>
                  <Icon name={s.icon} size={12} />
                  <span>{p.displayName}</span>
                  <span className="sr-only">: {t(s.label)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
