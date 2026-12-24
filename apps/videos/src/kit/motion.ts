import { Easing, interpolate, spring } from 'remotion';
import { FPS } from '../theme';

/** 0→1 between two frames, eased the way the app eases (easeOutCubic). */
export function ease(frame: number, from: number, to: number, curve = Easing.out(Easing.cubic)): number {
  return interpolate(frame, [from, to], [0, 1], {
    easing: curve,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

/** A spring that starts at `at`: a little overshoot, settles quickly, like a finger letting go. */
export function pop(frame: number, at: number, stiffness = 170, damping = 16): number {
  return spring({ frame: frame - at, fps: FPS, config: { stiffness, damping, mass: 0.9 } });
}

/** Linear mix. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
