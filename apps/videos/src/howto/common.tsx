import type { ReactNode } from 'react';
import { ease, mix } from '../kit/motion';
import { At } from '../kit/HowTo';
import { Pill, Row } from '../kit/more';
import { AppBar, Avatar, Panel } from '../kit/ui';
import { C } from '../theme';

/** The Profile tab, with the row that is about to be tapped pressed from `pressAt`. */
export function ProfileTab({ f, pressAt, press }: { f: number; pressAt: number; press: string }) {
  const rows: Array<[string, string, string]> = [
    ['person', 'Your details', 'Your name as on your ID'],
    ['id', 'ID check', 'Basic ID check'],
    ['wallet', 'Payout accounts', 'Where your pot is sent'],
    ['send', 'Telegram', 'Reminders and draw results'],
  ];
  return (
    <>
      <AppBar title="Profile" />
      <At y={60} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Avatar name="Hanna Tesfaye" size={52} />
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: C.ink }}>Hanna Tesfaye</div>
          <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 2 }}>0911 234 567</div>
        </div>
      </At>
      <At y={136}>
        <Panel style={{ padding: 0, overflow: 'hidden' }}>
          {rows.map(([icon, title, sub]) => (
            <Row
              key={title}
              icon={icon}
              title={title}
              sub={sub}
              pressed={title === press && f >= pressAt && f < pressAt + 12}
            />
          ))}
        </Panel>
      </At>
    </>
  );
}

/** Screen y of the Profile rows (for taps): Your details, ID check, Payout accounts, Telegram. */
export const PROFILE_ROW = {
  details: 40 + 136 + 29,
  id: 40 + 136 + 87,
  payout: 40 + 136 + 145,
  telegram: 40 + 136 + 203,
};

/**
 * A screen whose content scrolls: `stops` are [frame, scroll]; each move eases over 22 frames.
 * Content sits under an app bar (52 points).
 */
export function Scroll({
  f,
  stops,
  title,
  back = true,
  children,
}: {
  f: number;
  stops: Array<[number, number]>;
  title: string;
  back?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <AppBar title={title} back={back} />
      <div style={{ position: 'absolute', top: 52, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', transform: `translateY(${-scrollAt(f, stops)}px)` }}>
          {children}
        </div>
      </div>
    </>
  );
}

export function scrollAt(f: number, stops: Array<[number, number]>): number {
  let y = 0;
  let from = 0;
  for (const [at, to] of stops) {
    if (f >= at) y = mix(from, to, ease(f, at, at + 22));
    from = to;
  }
  return y;
}

/** Screen y (for taps) of content point y in a Scroll at frame f. */
export const inScroll = (y: number, scroll: number) => 40 + 52 + y - scroll;

/** A press: the thing shrinks a little for a few frames. */
export const pressed = (f: number, at: number) => (f >= at && f < at + 10 ? 0.96 : 1);

/** A neutral ID card drawing (no real card's design). */
export function IdCard({ w = 170 }: { w?: number }) {
  const h = w * 0.63;
  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: 10,
        background: 'linear-gradient(135deg, #E4EEE8, #CFE0D6)',
        border: '1px solid #B8CABF',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: w * 0.07,
          top: h * 0.2,
          width: w * 0.26,
          height: h * 0.58,
          borderRadius: 6,
          background: '#B9CCC0',
        }}
      >
        <div
          style={{
            width: '46%',
            height: '36%',
            borderRadius: '50%',
            background: '#8FA99A',
            margin: '14% auto 0',
          }}
        />
        <div
          style={{
            width: '76%',
            height: '30%',
            borderRadius: '40% 40% 0 0',
            background: '#8FA99A',
            margin: '6% auto 0',
          }}
        />
      </div>
      {[0.22, 0.38, 0.54, 0.7].map((t, i) => (
        <div
          key={t}
          style={{
            position: 'absolute',
            left: w * 0.4,
            top: h * t,
            width: w * (i === 0 ? 0.46 : 0.36 + (i % 2) * 0.12),
            height: h * 0.07,
            borderRadius: 3,
            background: '#9FB5A8',
          }}
        />
      ))}
    </div>
  );
}

export function StatusPill({ text, tone }: { text: string; tone: 'good' | 'gold' | 'info' | 'neutral' }) {
  return <Pill tone={tone}>{text}</Pill>;
}
