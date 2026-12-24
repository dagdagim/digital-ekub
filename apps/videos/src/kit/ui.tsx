import type { CSSProperties, ReactNode } from 'react';
import { C, FONT } from '../theme';

/** Widgets drawn the way the app draws them (same radii, lines and type), in screen points. */

export function AppBar({
  title,
  back = false,
  action,
}: {
  title: string;
  back?: boolean;
  action?: ReactNode;
}) {
  return (
    <div style={{ height: 52, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px' }}>
      {back && <span style={{ fontSize: 22, color: C.ink, width: 22 }}>←</span>}
      <span style={{ flex: 1, fontSize: 20, fontWeight: 700, color: C.ink }}>{title}</span>
      {action}
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 700, color: C.ink3, margin: '18px 4px 8px', letterSpacing: 0.2 }}>
      {children}
    </div>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 16,
        padding: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** A text field: label above, value inside, a darker border while it has the caret. */
export function Field({
  label,
  hint,
  children,
  focused = false,
  suffix,
  placeholder,
}: {
  label: string;
  hint?: string;
  children?: ReactNode;
  focused?: boolean;
  suffix?: string;
  placeholder?: string;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>{label}</div>
      <div
        style={{
          height: 48,
          borderRadius: 12,
          border: `${focused ? 2 : 1}px solid ${focused ? C.ink : '#C9CCD2'}`,
          background: C.surface,
          display: 'flex',
          alignItems: 'center',
          padding: focused ? '0 13px' : '0 14px',
          fontSize: 16,
          color: C.ink,
        }}
      >
        <span style={{ flex: 1 }}>{children ?? <span style={{ color: C.ink3 }}>{placeholder}</span>}</span>
        {suffix && <span style={{ color: C.ink3, fontSize: 15 }}>{suffix}</span>}
      </div>
      {hint && <div style={{ fontSize: 12, color: C.ink3, margin: '5px 2px 0' }}>{hint}</div>}
    </div>
  );
}

/** A choice row with a radio, like the app's option tiles. */
export function Option({ title, body, on = false }: { title: string; body?: string; on?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        padding: '12px 14px',
        borderRadius: 14,
        border: `${on ? 2 : 1}px solid ${on ? C.ink : C.line}`,
        background: on ? C.surface : C.surface2,
        marginBottom: 8,
      }}
    >
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          border: `2px solid ${on ? C.ink : '#9AA0A9'}`,
          flex: 'none',
          marginTop: 1,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {on && <span style={{ width: 10, height: 10, borderRadius: '50%', background: C.ink }} />}
      </span>
      <span>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.ink }}>{title}</div>
        {body && <div style={{ fontSize: 12.5, color: C.ink3, marginTop: 2, lineHeight: 1.35 }}>{body}</div>}
      </span>
    </div>
  );
}

export function Chip({ label, on = false }: { label: string; on?: boolean }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '8px 14px',
        borderRadius: 99,
        fontSize: 14,
        fontWeight: 600,
        border: `1px solid ${on ? C.ink : '#C9CCD2'}`,
        background: on ? C.ink : C.surface,
        color: on ? '#fff' : C.ink,
        marginRight: 8,
      }}
    >
      {label}
    </span>
  );
}

export function Button({
  children,
  kind = 'filled',
  style,
}: {
  children: ReactNode;
  kind?: 'filled' | 'sun' | 'outline';
  style?: CSSProperties;
}) {
  const bg = kind === 'filled' ? C.ink : kind === 'sun' ? C.sun : 'transparent';
  const fg = kind === 'filled' ? '#fff' : C.ink;
  return (
    <div
      style={{
        height: 52,
        borderRadius: 14,
        background: bg,
        color: fg,
        border: kind === 'outline' ? `1.5px solid ${C.ink}` : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        fontSize: 16,
        fontWeight: 700,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** The pot: the one yellow surface, with ink on it, as in the app. */
export function PotCard({ amount, sub }: { amount: string; sub: string }) {
  return (
    <div style={{ background: C.sun, borderRadius: 20, padding: '16px 18px', color: C.sunInk }}>
      <div style={{ fontSize: 13, fontWeight: 600 }}>Payout per round</div>
      <div
        style={{ fontFamily: FONT.wide, fontWeight: 800, fontSize: 30, letterSpacing: -0.5, marginTop: 2 }}
      >
        {amount} <span style={{ fontSize: 16, fontWeight: 700 }}>birr</span>
      </div>
      <div style={{ fontSize: 13, marginTop: 2 }}>{sub}</div>
    </div>
  );
}

/** Initials in a colour, the app's member avatars. */
export function Avatar({
  name,
  size = 36,
  square = false,
}: {
  name: string;
  size?: number;
  square?: boolean;
}) {
  const tones = [
    ['#DCEBFF', '#1D4A85'],
    ['#FFE3D6', '#8A3B16'],
    ['#DFF3E6', '#17663A'],
    ['#EFE3FF', '#4B2A7A'],
  ] as const;
  const [bg, fg] = tones[name.length % tones.length]!;
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: square ? 10 : '50%',
        background: bg,
        color: fg,
        display: 'grid',
        placeItems: 'center',
        fontSize: size * 0.38,
        fontWeight: 700,
        flex: 'none',
      }}
    >
      {initials}
    </span>
  );
}

/** The bottom bar of the app. */
export function NavBar({ active }: { active: 'Home' | 'Ekubs' | 'Inbox' | 'Profile' }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 760,
        height: 76,
        background: C.surface,
        borderTop: `1px solid ${C.line}`,
        display: 'flex',
        justifyContent: 'space-around',
        paddingTop: 10,
      }}
    >
      {(['Home', 'Ekubs', 'Inbox', 'Profile'] as const).map((n) => (
        <div
          key={n}
          style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: n === active ? C.ink : C.ink3 }}
        >
          <div
            style={{
              width: 56,
              height: 28,
              borderRadius: 14,
              margin: '0 auto 4px',
              background: n === active ? C.sun : 'transparent',
            }}
          />
          {n}
        </div>
      ))}
    </div>
  );
}
