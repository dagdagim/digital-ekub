import LINES from './lines.json';
import VOICES from './voices.gen.json';

/**
 * The v2 mini-movie's clock, in seconds (30 fps). Every spoken line starts at its `at` in
 * lines.json; its length and its loudness per frame (for the mouths) come from
 * voices.gen.json, which scripts/make-huss2-voices.py writes.
 */

export const FPS2 = 30;
export const SECONDS = 60;
export const HUSS2_FRAMES = SECONDS * FPS2;

export type Who =
  'narrator' | 'abebe' | 'brother' | 'collector' | 'member1' | 'member2' | 'operator' | 'selam' | 'mother';

export interface Line {
  id: string;
  who: Who;
  at: number;
  text: string;
  en: string;
  dur: number;
  env: number[];
}

const voices = VOICES as Record<string, { dur: number; env: number[] }>;
export const LINES2: Line[] = (LINES as Array<Omit<Line, 'dur' | 'env'>>).map((l) => ({
  ...l,
  dur: voices[l.id]!.dur,
  env: voices[l.id]!.env,
}));
export const line = (id: string) => LINES2.find((l) => l.id === id)!;

/** How open `who`'s mouth is at time t (0 when they're not speaking). */
export function talkOf(who: Who, t: number): number {
  for (const l of LINES2) {
    if (l.who !== who) continue;
    const k = Math.floor((t - l.at) * FPS2);
    if (k >= 0 && k < l.env.length) return l.env[k]!;
  }
  return 0;
}

/** A mouth shape that changes every few frames while speaking. */
export const visemeAt = (t: number) => {
  const k = Math.floor(t * 10);
  return Math.floor(Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 3);
};

/** Is anyone speaking at t (for ducking the music)? */
export const speaking = (t: number) => LINES2.some((l) => t >= l.at - 0.08 && t < l.at + l.dur + 0.12);

/** Scenes, [start, end) in seconds. */
export const SC = {
  bedroom: [0, 12.2],
  courtyard: [12.2, 20.95],
  call: [20.95, 25.9],
  huss: [25.9, 27.7],
  glow: [27.7, 29.6],
  selam: [29.6, 36.6],
  app: [36.6, 40.0],
  stars: [40.0, 44.25],
  draw: [44.25, 50.8],
  shop: [50.8, 57.3],
  end: [57.3, 60],
} as const satisfies Record<string, readonly [number, number]>;
export type SceneId = keyof typeof SC;

/** When BEFORE ends and AFTER begins (for the grade). */
export const BEFORE_END = SC.huss[1];
export const AFTER_START = SC.glow[0] + 1.6;

/** Cuts inside scenes (seconds) that get a whip pan; scene starts get one too. */
export const WHIPS = [6.85, 15.35, 16.1, 17.35, 22.9, 23.75, 34.2, 38.9, 46.3, 48.95, 51.8, 53.85, 56.1];

/** Sound effects: [seconds, file, volume]. Files are public/audio/<file>.wav: v1's effects
 * (huss/) are reused, v2's own are in huss2/. */
export const SFX2: Array<[number, string, number]> = [
  [0, 'huss2/rain', 0.5],
  [0.05, 'huss2/thunder', 0.35],
  [2.9, 'huss2/flick', 0.5],
  [3.45, 'huss2/flick', 0.5],
  [4.0, 'huss2/flick', 0.5],
  [4.55, 'huss2/flick', 0.5],
  [4.9, 'huss2/rustle', 0.7],
  [5.55, 'huss2/rustle', 0.5],
  [5.75, 'huss2/wink', 0.6],
  [6.15, 'huss2/steps', 0.6],
  [6.7, 'huss2/door', 0.6],
  [7.0, 'huss/tiptoe', 0.6],
  [7.95, 'huss2/rustle', 0.6],
  [8.2, 'huss/grab', 0.8],
  [9.6, 'huss2/steps-fast', 0.6],
  [10.0, 'huss2/door', 0.5],
  [10.75, 'huss2/rustle', 0.6],
  [11.05, 'huss2/thunder', 0.7],
  [11.1, 'huss/wahwah', 0.6],
  [12.2, 'huss2/slowmo', 0.7],
  [12.85, 'huss2/splash', 0.6],
  [13.3, 'huss2/rummage', 0.6],
  [15.32, 'huss2/bang', 0.7],
  [17.3, 'huss/whoosh', 0.4],
  [19.9, 'huss2/umbrella', 0.6],
  [20.1, 'huss2/steps-wet', 0.6],
  [21.0, 'huss2/dial', 0.5],
  [21.3, 'huss2/ring', 0.45],
  [22.9, 'huss2/buzz', 0.6],
  [23.4, 'huss/poweroff', 0.5],
  [23.75, 'huss2/beeps', 0.4],
  [25.86, 'huss/scratch', 0.8],
  [25.9, 'huss/boom', 0.75],
  [27.75, 'huss2/buzz', 0.5],
  [27.9, 'huss2/shimmer', 0.6],
  [28.3, 'huss2/riser', 0.6],
  [29.45, 'huss/whoosh', 0.7],
  [29.6, 'huss2/sparkle', 0.6],
  [29.6, 'huss2/birds', 0.4],
  [34.2, 'huss/pop', 0.6],
  [34.9, 'huss/pop', 0.5],
  [35.6, 'huss/pop', 0.5],
  [36.95, 'huss2/tap', 0.8],
  [37.0, 'huss/ding', 0.6],
  [38.3, 'huss2/tap', 0.8],
  [38.4, 'huss/kaching', 0.7],
  [38.9, 'huss/whoosh', 0.5],
  [40.45, 'huss/star', 0.5],
  [40.85, 'huss/star', 0.5],
  [41.25, 'huss/star', 0.5],
  [41.65, 'huss/star', 0.5],
  [42.05, 'huss/star', 0.6],
  [42.2, 'huss/aww', 0.5],
  [46.3, 'huss2/drumroll', 0.7],
  [48.0, 'huss/reveal', 0.7],
  [48.3, 'huss/coins', 0.6],
  [49.0, 'huss/trill', 0.45],
  [49.1, 'huss2/cheer', 0.5],
  [50.85, 'huss/shutter', 0.7],
  [51.3, 'huss/kaching', 0.5],
  [52.0, 'huss/aww', 0.5],
  [53.9, 'huss/boing', 0.6],
  [56.15, 'huss/pop', 0.6],
  [57.3, 'huss/sting', 0.7],
];
