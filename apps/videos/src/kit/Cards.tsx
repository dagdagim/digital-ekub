import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { C, FONT } from '../theme';
import { ease, pop } from './motion';

const ARCS = [
  'M36.95 10.56A22 22 0 0 1 48.09 17',
  'M53.04 25.57A22 22 0 0 1 53.04 38.43',
  'M48.09 47A22 22 0 0 1 36.95 53.44',
  'M27.05 53.44A22 22 0 0 1 15.91 47',
  'M10.96 38.43A22 22 0 0 1 10.96 25.57',
  'M15.91 17A22 22 0 0 1 27.05 10.56',
];

/**
 * The app icon (apps/web/src/app/icon.svg): six members around the pot, the pointer on whose
 * turn it is. `turn` (0–6, fractional while moving) turns the pointer and lights that member.
 */
export function Mark({ size = 120, turn = 0 }: { size?: number; turn?: number }) {
  const lit = Math.round(turn) % 6;
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024">
      <rect width="1024" height="1024" rx="224" fill={C.sun} />
      <g transform="translate(512 512) scale(11.6) translate(-32 -32)">
        {ARCS.map((d, i) => (
          <path
            key={d}
            d={d}
            fill="none"
            stroke={i === lit ? '#ffffff' : C.ink}
            strokeWidth="7"
            strokeLinecap="round"
          />
        ))}
        <g transform={`rotate(${turn * 60} 32 32)`}>
          <path d="M32 32L38.6 20.57" stroke="#ffffff" strokeWidth="4.6" strokeLinecap="round" />
        </g>
        <circle cx="32" cy="32" r="7.6" fill={C.ink} />
        <circle cx="32" cy="32" r="4.4" fill="none" stroke={C.sun} strokeWidth="1.5" opacity=".6" />
      </g>
    </svg>
  );
}

/**
 * Opening card: what this video teaches and how long it takes, in the heavy wide type of the
 * app. The words come up one line at a time, the way a sign is read.
 */
export function TitleCard({ kicker, lines, length }: { kicker: string; lines: string[]; length: string }) {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.sun, padding: '0 80px', justifyContent: 'center' }}>
      <div
        style={{
          fontFamily: FONT.sans,
          fontWeight: 700,
          fontSize: 38,
          color: C.ink,
          letterSpacing: 1,
          opacity: ease(f, 2, 14),
          marginBottom: 30,
        }}
      >
        {kicker}
      </div>
      {lines.map((line, i) => {
        const p = pop(f, 6 + i * 6, 160, 17);
        return (
          <div key={line} style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontFamily: FONT.wide,
                fontWeight: 800,
                fontSize: 132,
                lineHeight: 1.0,
                letterSpacing: -3,
                color: C.ink,
                transform: `translateY(${(1 - p) * 110}%)`,
              }}
            >
              {line}
            </div>
          </div>
        );
      })}
      <div
        style={{
          marginTop: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          opacity: ease(f, 26, 40),
        }}
      >
        <span
          style={{
            fontFamily: FONT.sans,
            fontWeight: 700,
            fontSize: 32,
            padding: '12px 24px',
            borderRadius: 99,
            border: `3px solid ${C.ink}`,
            color: C.ink,
          }}
        >
          {length}
        </span>
        <span style={{ fontFamily: FONT.sans, fontSize: 32, color: C.ink, opacity: 0.75 }}>Digital Ekub</span>
      </div>
    </AbsoluteFill>
  );
}

/** Closing card: the one thing to remember, then where to find more help. */
export function EndCard({ line, sub, foot }: { line: string[]; sub: string; foot: string }) {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, padding: '0 80px', justifyContent: 'center' }}>
      <div
        style={{
          transform: `scale(${0.8 + 0.2 * pop(f, 0)})`,
          transformOrigin: 'left center',
          marginBottom: 60,
        }}
      >
        <Mark size={150} turn={pop(f, 14, 90, 12)} />
      </div>
      {line.map((l, i) => {
        const p = pop(f, 6 + i * 5, 160, 18);
        return (
          <div key={l} style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontFamily: FONT.wide,
                fontWeight: 800,
                fontSize: 104,
                lineHeight: 1.04,
                letterSpacing: -2,
                color: i === line.length - 1 ? C.sun : '#fff',
                transform: `translateY(${(1 - p) * 110}%)`,
              }}
            >
              {l}
            </div>
          </div>
        );
      })}
      <div
        style={{
          fontFamily: FONT.sans,
          fontSize: 40,
          color: 'rgba(255,255,255,0.78)',
          marginTop: 40,
          opacity: ease(f, 22, 36),
          lineHeight: 1.3,
        }}
      >
        {sub}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          bottom: 120,
          fontFamily: FONT.sans,
          fontSize: 30,
          color: 'rgba(255,255,255,0.6)',
          borderTop: '2px solid rgba(255,255,255,0.18)',
          paddingTop: 30,
          opacity: ease(f, 30, 44),
        }}
      >
        {foot}
      </div>
    </AbsoluteFill>
  );
}
