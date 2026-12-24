import type { CSSProperties, ReactNode } from 'react';
import { Img, staticFile } from 'remotion';
import { C, FONT } from '../theme';
import { ease, pop } from './motion';

/** More of the app's widgets, drawn the same way as ui.tsx (screen points). */

const ICONS: Record<string, string> = {
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  id: 'M3 6h18v12H3zM7 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0M13 9h5M13 12h5M6 15h6',
  shield: 'M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3zM3 7l12-3v3M16 13h2',
  send: 'M21 3L3 11l7 2 2 7z M10 13l11-10',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM16 16l5 5',
  camera: 'M4 7h4l2-2h4l2 2h4v12H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  face: 'M12 21a8 9 0 1 0 0-18 8 9 0 0 0 0 18zM9 10v1M15 10v1M9 15c1.6 1.4 4.4 1.4 6 0',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01',
  chevron: 'M9 6l6 6-6 6',
};

export function Icon({
  name,
  size = 20,
  color = C.ink,
  stroke = 1.8,
}: {
  name: string;
  size?: number;
  color?: string;
  stroke?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: 'none' }}>
      <path
        d={ICONS[name]}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A round icon on a soft tile, as list rows lead in the app. */
export function LeadIcon({ name, tone = C.sunken }: { name: string; tone?: string }) {
  return (
    <span
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        background: tone,
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
      }}
    >
      <Icon name={name} size={19} />
    </span>
  );
}

/** A list row: icon, title (and a line under it), a chevron. */
export function Row({
  icon,
  title,
  sub,
  pressed = false,
  trailing,
}: {
  icon: string;
  title: string;
  sub?: string;
  pressed?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        height: 58,
        padding: '0 14px',
        background: pressed ? C.sunken : C.surface,
        borderBottom: `1px solid ${C.line}`,
      }}
    >
      <LeadIcon name={icon} />
      <span style={{ flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.ink }}>{title}</div>
        {sub && <div style={{ fontSize: 12.5, color: C.ink3, marginTop: 1 }}>{sub}</div>}
      </span>
      {trailing ?? <Icon name="chevron" size={18} color={C.ink3} />}
    </div>
  );
}

/** Title and a short explanation at the top of a step screen, like the app's guide text. */
export function Lead({ title, body }: { title: string; body?: string }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 700, color: C.ink, letterSpacing: -0.2, lineHeight: 1.2 }}>
        {title}
      </div>
      {body && <div style={{ fontSize: 14.5, color: C.ink2, marginTop: 6, lineHeight: 1.4 }}>{body}</div>}
    </div>
  );
}

/** Six code boxes; `value` is what has been typed so far. */
export function CodeBoxes({
  value,
  focused = true,
  hidden = false,
}: {
  value: string;
  focused?: boolean;
  hidden?: boolean;
}) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {Array.from({ length: 6 }, (_, i) => {
        const ch = value[i];
        const active = focused && i === value.length;
        return (
          <div
            key={i}
            style={{
              flex: 1,
              height: 54,
              borderRadius: 12,
              border: `${active ? 2 : 1}px solid ${active ? C.ink : '#C9CCD2'}`,
              background: C.surface,
              display: 'grid',
              placeItems: 'center',
              fontSize: 22,
              fontWeight: 700,
              color: C.ink,
            }}
          >
            {ch ? (
              hidden ? (
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: C.ink }} />
              ) : (
                ch
              )
            ) : (
              ''
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Characters of `text` typed by frame f, starting at `at`, `every` frames apart. */
export const typedAt = (text: string, f: number, at: number, every = 4) =>
  text.slice(0, Math.max(0, Math.min(text.length, Math.floor((f - at) / every) + 1)));

export function Check({ on, label }: { on: boolean; label: string }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          border: `2px solid ${C.ink}`,
          background: on ? C.ink : C.surface,
          display: 'grid',
          placeItems: 'center',
          flex: 'none',
        }}
      >
        {on && <Icon name="check" size={16} color="#fff" stroke={2.6} />}
      </span>
      <span style={{ fontSize: 14.5, color: C.ink, lineHeight: 1.35 }}>{label}</span>
    </div>
  );
}

export function Toggle({ on, label, sub }: { on: boolean; label: string; sub?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.ink }}>{label}</div>
        {sub && <div style={{ fontSize: 12.5, color: C.ink3, marginTop: 2 }}>{sub}</div>}
      </span>
      <span
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          background: on ? C.ink : '#C9CCD2',
          position: 'relative',
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: 3,
            left: on ? 23 : 3,
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: '#fff',
          }}
        />
      </span>
    </div>
  );
}

/** The dark message at the bottom, shown between `from` and `to`. */
export function Snack({
  f,
  from,
  to,
  text,
  y = 540,
}: {
  f: number;
  from: number;
  to: number;
  text: string;
  y?: number;
}) {
  const p = ease(f, from, from + 12) * (1 - ease(f, to - 12, to));
  if (p <= 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: y + (1 - p) * 30,
        opacity: p,
        background: C.ink,
        color: '#fff',
        borderRadius: 12,
        padding: '14px 16px',
        fontSize: 14,
        fontWeight: 500,
        zIndex: 5,
      }}
    >
      {text}
    </div>
  );
}

/** A phone notification sliding down from the top. */
export function Banner({
  f,
  from,
  to,
  title,
  body,
}: {
  f: number;
  from: number;
  to: number;
  title: string;
  body: string;
}) {
  const p = pop(f, from, 160, 20) * (1 - ease(f, to - 10, to));
  if (f < from) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 10,
        right: 10,
        top: -90 + p * 98,
        background: 'rgba(255,255,255,0.97)',
        borderRadius: 18,
        padding: '12px 14px',
        boxShadow: '0 8px 24px rgba(22,24,29,0.18)',
        display: 'flex',
        gap: 10,
        zIndex: 6,
      }}
    >
      <span
        style={{
          width: 34,
          height: 34,
          borderRadius: 9,
          background: C.sun,
          display: 'grid',
          placeItems: 'center',
          flex: 'none',
        }}
      >
        <Icon name="bell" size={18} />
      </span>
      <span>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{title}</div>
        <div style={{ fontSize: 13, color: C.ink2, marginTop: 2, lineHeight: 1.35 }}>{body}</div>
      </span>
    </div>
  );
}

/** A sheet rising from the bottom over a dimmed screen; `p` 0..1. */
export function Sheet({ p, top = 200, children }: { p: number; top?: number; children: ReactNode }) {
  if (p <= 0.001) return null;
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: `rgba(22,24,29,${0.35 * p})`, zIndex: 3 }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: top + (1 - p) * 700,
          height: 900,
          background: C.surface,
          borderRadius: '24px 24px 0 0',
          padding: '12px 20px',
          zIndex: 4,
        }}
      >
        <div
          style={{ width: 40, height: 4, borderRadius: 2, background: '#C9CCD2', margin: '0 auto 14px' }}
        />
        {children}
      </div>
    </>
  );
}

/** A wallet by its logo, as the app shows payment and payout choices. */
export function Provider({
  logo,
  name,
  on = false,
  extra,
}: {
  logo?: 'telebirr' | 'cbe';
  name: string;
  on?: boolean;
  extra?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 14,
        border: `${on ? 2 : 1}px solid ${on ? C.sun : C.line}`,
        background: on ? C.goldSoft : C.surface,
        marginBottom: 8,
      }}
    >
      {logo ? (
        <Img
          src={staticFile(`logos/${logo}.png`)}
          style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover' }}
        />
      ) : (
        <span
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: C.sunken,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name="wallet" />
        </span>
      )}
      <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: C.ink }}>{name}</span>
      {extra && <span style={{ fontSize: 12.5, color: C.ink3 }}>{extra}</span>}
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          border: `2px solid ${on ? C.ink : '#9AA0A9'}`,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {on && <span style={{ width: 10, height: 10, borderRadius: '50%', background: C.ink }} />}
      </span>
    </div>
  );
}

/** Five stars, filled to `value` (0–5), the app's payment record. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24">
            <defs>
              <linearGradient id={`st${i}-${Math.round(fill * 100)}`}>
                <stop offset={`${fill * 100}%`} stopColor={C.sun} />
                <stop offset={`${fill * 100}%`} stopColor="#D5D8DD" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
              fill={`url(#st${i}-${Math.round(fill * 100)})`}
              stroke={fill > 0 ? '#C99400' : '#B9BDC4'}
              strokeWidth="1"
            />
          </svg>
        );
      })}
    </span>
  );
}

/** A green tick in a circle, popping in at `at`. */
export function DoneTick({ f, at, size = 64 }: { f: number; at: number; size?: number }) {
  const p = pop(f, at, 180, 14);
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: C.goodSoft,
        display: 'grid',
        placeItems: 'center',
        transform: `scale(${f < at ? 0 : p})`,
      }}
    >
      <Icon name="check" size={size * 0.55} color={C.good} stroke={2.6} />
    </span>
  );
}

/** A status pill. */
export function Pill({
  children,
  tone = 'neutral',
  style,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'good' | 'gold' | 'info';
  style?: CSSProperties;
}) {
  const [bg, fg] =
    tone === 'good'
      ? [C.goodSoft, C.good]
      : tone === 'gold'
        ? [C.goldSoft, C.goldText]
        : tone === 'info'
          ? [C.infoSoft, C.info]
          : [C.sunken, C.ink2];
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '4px 10px',
        borderRadius: 99,
        background: bg,
        color: fg,
        fontSize: 12.5,
        fontWeight: 700,
        ...style,
      }}
    >
      {children}
    </span>
  );
}

/** Big amount in the wide face. */
export function Amount({ value, size = 30, unit = 'birr' }: { value: string; size?: number; unit?: string }) {
  return (
    <span
      style={{ fontFamily: FONT.wide, fontWeight: 800, fontSize: size, letterSpacing: -0.5, color: C.ink }}
    >
      {value} <span style={{ fontFamily: FONT.sans, fontSize: size * 0.5, fontWeight: 700 }}>{unit}</span>
    </span>
  );
}

/** A label/value line in a receipt or summary. */
export function Line({ k, v, bold = false }: { k: string; v: ReactNode; bold?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        padding: '9px 0',
        borderBottom: `1px solid ${C.line}`,
        fontSize: 14,
      }}
    >
      <span style={{ color: C.ink3 }}>{k}</span>
      <span style={{ color: C.ink, fontWeight: bold ? 700 : 600 }}>{v}</span>
    </div>
  );
}
