import { interpolate, useCurrentFrame } from 'remotion';
import { C } from '../theme';
import { ease, mix } from './motion';

export interface TapStop {
  /** Frame the finger arrives. */
  at: number;
  /** Position in screen points (390-wide layout). */
  x: number;
  y: number;
  /** Press here (a ring spreads) or only rest. */
  press?: boolean;
}

/**
 * Where the finger is: a soft ink dot that travels on a slight curve between stops (hands don't
 * move in straight lines) and leaves a ring when it presses. Drawn in screen points, so it sits
 * inside the scaled phone screen.
 */
export function Tap({ stops, appear, leave }: { stops: TapStop[]; appear: number; leave: number }) {
  const f = useCurrentFrame();
  if (f < appear || f > leave + 12 || stops.length === 0) return null;
  let x = stops[0]!.x;
  let y = stops[0]!.y;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    const travel = Math.max(10, Math.min(22, Math.hypot(b.x - a.x, b.y - a.y) / 12));
    const t = ease(f, b.at - travel, b.at);
    if (t > 0) {
      // A gentle arc: the midpoint is lifted sideways a little.
      const lift = Math.sin(t * Math.PI) * Math.min(30, Math.abs(b.y - a.y) * 0.12);
      x = mix(a.x, b.x, t) + lift;
      y = mix(a.y, b.y, t);
    }
  }
  const fade = interpolate(f, [appear, appear + 8, leave, leave + 12], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const press = stops.find((s) => s.press && f >= s.at && f < s.at + 16);
  const p = press ? (f - press.at) / 16 : 0;
  const squeeze = press ? 1 - Math.sin(Math.min(1, p * 2) * Math.PI) * 0.18 : 1;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: fade }}>
      {press && (
        <div
          style={{
            position: 'absolute',
            left: x - 30 * p - 6,
            top: y - 30 * p - 6,
            width: 12 + 60 * p,
            height: 12 + 60 * p,
            borderRadius: '50%',
            border: `2px solid ${C.ink}`,
            opacity: 0.45 * (1 - p),
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: x - 15,
          top: y - 15,
          width: 30,
          height: 30,
          borderRadius: '50%',
          background: 'rgba(22,24,29,0.28)',
          border: '2px solid rgba(255,255,255,0.9)',
          transform: `scale(${squeeze})`,
          boxShadow: '0 2px 6px rgba(22,24,29,0.25)',
        }}
      />
    </div>
  );
}
