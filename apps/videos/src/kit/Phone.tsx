import type { CSSProperties, ReactNode } from 'react';
import { C, FONT } from '../theme';

/** App screens are laid out at phone size (390 wide) and scaled up inside the frame. */
export const SCREEN_W = 390;
export const SCALE = 2.05;

/**
 * A plain dark phone: no fake reflections or glow, the same body the app runs on. The bottom
 * runs off the frame, so the screen gets the room and the video reads like a close-up.
 */
export function Phone({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const w = SCREEN_W * SCALE;
  return (
    <div
      style={{
        position: 'absolute',
        width: w + 36,
        height: 1700,
        borderRadius: 112,
        background: '#0E0F12',
        padding: 18,
        boxShadow: '0 40px 80px rgba(22,24,29,0.18), 0 6px 16px rgba(22,24,29,0.12)',
        ...style,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: w,
          height: '100%',
          borderRadius: 96,
          overflow: 'hidden',
          background: C.canvas,
        }}
      >
        <div
          style={{
            width: SCREEN_W + 1,
            transform: `scale(${SCALE})`,
            transformOrigin: 'top left',
            fontFamily: FONT.sans,
          }}
        >
          <StatusBar />
          {children}
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div
      style={{
        height: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 26px 0',
        fontSize: 13,
        fontWeight: 600,
        color: C.ink,
      }}
    >
      <span>9:41</span>
      <span style={{ width: 90, height: 24, borderRadius: 14, background: '#0E0F12', marginTop: 2 }} />
      <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <Bars />
        <span style={{ width: 22, height: 11, border: `1.5px solid ${C.ink}`, borderRadius: 3, padding: 1 }}>
          <span
            style={{ display: 'block', width: '70%', height: '100%', background: C.ink, borderRadius: 1 }}
          />
        </span>
      </span>
    </div>
  );
}

function Bars() {
  return (
    <span style={{ display: 'flex', gap: 1.5, alignItems: 'flex-end', height: 11 }}>
      {[4, 6, 8, 10].map((h) => (
        <span key={h} style={{ width: 3, height: h, background: C.ink, borderRadius: 1 }} />
      ))}
    </span>
  );
}
