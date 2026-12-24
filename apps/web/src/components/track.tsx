import { initials } from '@digital-ekub/web-kit/format';
import { Icon } from '@digital-ekub/web-kit/ui';
import { useT, type T } from '@/i18n/I18n';

/** Past this many rounds single cells get too small to read; the line turns into a bar. */
const MAX_CELLS = 24;

export interface TrackProps {
  total: number;
  /** The round in progress, or null before the first one. */
  current: number | null;
  /** Rounds already paid out. */
  done: number;
  /** The round in which the signed-in customer receives the pot. */
  mine?: number | null;
  /** Who receives in each round, by round number. */
  people?: ReadonlyMap<number, string>;
}

function describe({ total, current, done, mine }: TrackProps, t: T): string {
  const now = current
    ? t('Round {n} of {total}', { n: current, total })
    : t('{total} rounds, not started', { total });
  const paid = t('{n} paid out', { n: done });
  const turn = mine ? `. ${t('You receive the pot in round {n}', { n: mine })}` : '';
  return `${now}. ${paid}${turn}.`;
}

/**
 * The round line: one cell per round, in payout order. It is the one drawing the whole product
 * shares, because it answers what everyone in an Ekub asks: where are we, and when is it my turn?
 */
export function RoundTrack(props: TrackProps) {
  const { total, current, done, mine, people } = props;
  const t = useT();
  if (total > MAX_CELLS) {
    return (
      <div className="track-bar">
        <progress value={current ?? done} max={Math.max(total, 1)} aria-label={describe(props, t)} />
        <span>
          {current ? t('Round {n} of {total}', { n: current, total }) : t('{total} rounds', { total })}
          {mine ? ` · ${t('your turn is round {n}', { n: mine })}` : ''}
        </span>
      </div>
    );
  }
  return (
    <div
      className={`track ${people ? 'named' : ''} ${total > 8 ? 'dense' : ''}`}
      role="img"
      aria-label={describe(props, t)}
    >
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const state = n <= done ? 'done' : n === current ? 'now' : 'next';
        const who = people?.get(n);
        return (
          <span key={n} className={`cell ${state} ${n === mine ? 'mine' : ''}`}>
            <span className="cell-box">
              {state === 'done' ? <Icon name="check" /> : who ? initials(who) : n}
            </span>
            <span className="cell-note">
              {n === mine ? t('You') : state === 'now' ? t('Now') : who ? who.split(' ')[0] : ''}
            </span>
          </span>
        );
      })}
    </div>
  );
}
