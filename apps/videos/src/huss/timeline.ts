/**
 * The "ሁስ!" promo's clock: 120 bpm, so one beat is 15 frames and a bar 60. Everything (cuts,
 * captions, sounds, moves) is placed in beats, so it stays on the music bed in
 * scripts/make-huss-audio.mjs.
 */
export const BEAT = 15;
export const at = (beat: number) => Math.round(beat * BEAT);
export const TOTAL_BEATS = 104;
export const HUSS_FRAMES = at(TOTAL_BEATS) + 30;

/** Scenes, in beats: [start, end). */
export const SCENES = {
  hook: [0, 4],
  home: [4, 20],
  oldEkub: [20, 36],
  digital: [36, 60],
  draw: [60, 80],
  shop: [80, 96],
  end: [96, TOTAL_BEATS],
} as const;

export type Tone = 'white' | 'gold' | 'red' | 'green';

/** One word (or two) on the beat. Each stays until the next one, or `until`. */
export interface Caption {
  beat: number;
  text: string;
  tone?: Tone;
  size?: number;
  until?: number;
  /** Where on screen, from the top (default high, clear of TikTok's buttons and caption). */
  y?: number;
}

export const CAPTIONS: Caption[] = [
  { beat: 1, text: 'አበበ', tone: 'gold', until: 4 },
  // Home: the tin under the mattress.
  { beat: 4, text: 'ብሬ', until: 6 },
  { beat: 6, text: 'ቆርቆሮ ውስጥ', until: 8 },
  { beat: 8, text: 'ፍራሽ ስር', until: 10 },
  { beat: 10, text: 'አስተማማኝ!', tone: 'green', until: 12 },
  { beat: 12, text: 'ወንድሜ...', until: 14 },
  { beat: 14, text: 'ገበያ!', tone: 'gold', until: 16 },
  { beat: 16, text: 'ብሬስ?', until: 18 },
  { beat: 18, text: 'ሁስ!', tone: 'red', size: 330, until: 20 },
  // The old ekub.
  { beat: 20, text: 'እቁብ', until: 22 },
  { beat: 22, text: 'ከፈልኩ', until: 24 },
  { beat: 24, text: 'ተራዬ!', tone: 'gold', until: 26 },
  { beat: 26, text: 'ደወልኩ', until: 28 },
  { beat: 28, text: 'ዝግ ነው!', tone: 'red', until: 30 },
  { beat: 30, text: 'ቻው!', until: 32 },
  { beat: 34, text: 'ሁስ!', tone: 'red', size: 330, until: 36 },
  // Digital Ekub.
  { beat: 36, text: 'ተመልከት!', until: 38 },
  { beat: 38, text: 'ዲጂታል እቁብ', tone: 'gold', until: 40 },
  { beat: 40, text: 'ተቀላቀልኩ', tone: 'green', until: 44 },
  { beat: 44, text: 'በየወሩ', until: 48 },
  { beat: 48, text: 'ደረጃዬ', until: 52 },
  { beat: 52, text: 'ታማኝ!', tone: 'gold', until: 56 },
  { beat: 56, text: 'ቀላል!', tone: 'green', until: 60 },
  // Draw day.
  { beat: 60, text: 'የእጣ ቀን', tone: 'gold', until: 64 },
  { beat: 64, text: 'ማን?', until: 68 },
  { beat: 68, text: 'ማን??', until: 72 },
  { beat: 72, text: 'አበበ!', tone: 'gold', size: 260, until: 74 },
  { beat: 74, text: 'ደረሰኝ!', tone: 'green', until: 77 },
  { beat: 77, text: 'እልልል!', tone: 'gold', until: 80 },
  // The shop and his mother.
  { beat: 80, text: 'የራሴ', until: 82 },
  { beat: 82, text: 'ሱቅ!', tone: 'gold', until: 86 },
  { beat: 88, text: 'እማዬ', until: 90 },
  { beat: 90, text: 'ኮራች!', tone: 'gold', until: 96 },
];

/** Sound effects, in beats (fractions allowed), with their volume. */
export const SOUNDS: Array<[beat: number, file: string, volume: number]> = [
  [0, 'whoosh', 0.6],
  [0.4, 'boing', 0.5],
  [4, 'whoosh', 0.55],
  [4.5, 'coin', 0.45],
  [5, 'coin', 0.45],
  [5.5, 'coin', 0.45],
  [6.5, 'coin', 0.6],
  [8, 'grab', 0.5],
  [10, 'boing', 0.4],
  [12, 'tiptoe', 0.7],
  [13, 'grab', 0.6],
  [14, 'kaching', 0.5],
  [16.5, 'scratch', 0.7],
  [18, 'boom', 0.75],
  [20, 'whoosh', 0.55],
  [20.5, 'coin', 0.5],
  [22, 'coin', 0.5],
  [22.5, 'coin', 0.5],
  [23, 'coin', 0.5],
  [24, 'ding', 0.5],
  [26, 'ring', 0.55],
  [28, 'poweroff', 0.8],
  [30, 'whoosh', 0.7],
  [32, 'wahwah', 0.55],
  [34, 'boom', 0.75],
  [36, 'whoosh', 0.55],
  [36.2, 'pop', 0.5],
  [38, 'star', 0.5],
  [40, 'pop', 0.6],
  [41, 'ding', 0.6],
  [44, 'ding', 0.45],
  [45, 'ding', 0.45],
  [46, 'ding', 0.45],
  [47, 'ding', 0.45],
  [48, 'star', 0.45],
  [49, 'star', 0.45],
  [50, 'star', 0.45],
  [51, 'star', 0.45],
  [52, 'star', 0.6],
  [56, 'pop', 0.7],
  [60, 'whoosh', 0.6],
  [62, 'drumroll', 0.6],
  [72, 'reveal', 0.6],
  [73, 'coins', 0.6],
  [77, 'trill', 0.55],
  [80, 'shutter', 0.7],
  [84, 'kaching', 0.6],
  [88, 'aww', 0.6],
  [96, 'sting', 0.8],
];
