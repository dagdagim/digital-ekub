/**
 * Music and effects for the v2 mini-movie "Life BEFORE vs AFTER Digital Ekub", made from
 * scratch (no samples, nobody else's licence).
 *
 *   node scripts/make-huss2-audio.mjs → public/audio/huss2/music.wav and public/audio/huss2/*.wav
 *
 * It first rebuilds v1's effects (public/audio/huss/), which v2 reuses for pops, whooshes,
 * coins and the like. The music follows the story's clock (src/huss2/timeline.ts, SC):
 * BEFORE is a small, sneaky-then-tense tune in a minor (tizita-like) scale that stops dead on
 * "ሁስ!"; AFTER is a warm bati-major groove whose beat lands the draw's reveal on a downbeat.
 * The video ducks it under the dialogue.
 */
import { mkdirSync } from 'node:fs';
import {
  add,
  bandNoise,
  bass808,
  clap,
  crash,
  hat,
  hz,
  human,
  kebero,
  kick,
  krar,
  m,
  pad,
  partials,
  reverb,
  riser,
  rnd,
  setSeed,
  shaker,
  snare,
  SR,
  sweep,
  track,
  writeWav,
} from './synth.mjs';

await import('./make-huss-audio.mjs');

mkdirSync(new URL('../public/audio/huss2/', import.meta.url), { recursive: true });
const out = (name) => `huss2/${name}.wav`;
const n = (name) => hz(m(name));

// The story's clock, in seconds (keep in step with SC in src/huss2/timeline.ts).
const T = {
  sneaky: 6.85,
  sad: 10.3,
  courtyard: 12.2,
  argue: 13.25,
  call: 20.95,
  huss: 25.9,
  swell: 27.9,
  after: 29.6,
  build: 46.3,
  reveal: 48.0,
  shop: 50.8,
  end: 57.3,
  total: 60,
};

// ------------------------------------------------------------------ music

function before(tr) {
  const beat = 60 / 92;
  const e = beat / 2;
  // Night: a soft plucked figure over a low pad (a minor, tizita-like: A B C E F).
  const night = ['A3', 'C4', 'E4', 'C4', 'B3', 'E4', 'F4', 'E4'];
  for (let t = 0.2, k = 0; t < T.sneaky; t += e, k++) {
    add(tr, t + human(0.006), krar(n(night[k % 8]), 1.1, 0.25), 0.16 * (k % 2 ? 0.7 : 1), -0.2);
  }
  add(tr, 0, pad([n('A2'), n('E3'), n('C4')], T.sneaky + 0.6), 0.06);
  // Sneaky: staccato bass on the beat, a high answer off it (the brother tiptoes in).
  const walk = ['A2', 'C3', 'E3', 'F3', 'E3', 'C3', 'B2', 'G#2'];
  for (let t = T.sneaky, k = 0; t < T.sad - 0.1; t += beat, k++) {
    add(tr, t, krar(n(walk[k % 8]), 0.25, 0.1), 0.34, -0.1);
    add(tr, t + e, krar(n(['E5', 'F5', 'E5', 'B4'][k % 4]), 0.2, 0.6), 0.08, 0.4);
    if (k % 2 === 1) add(tr, t + e, shaker(0.05, 0.9), 0.05, 0.3);
  }
  // Sad: the money is gone. One low chord, falling.
  add(tr, T.sad, pad([n('A2'), n('C3'), n('E3')], 1.9), 0.09);
  add(tr, T.sad + 0.05, bass808(n('F1'), 0.9), 0.22);
  add(tr, T.sad + 0.95, bass808(n('E1'), 1.0), 0.22);
  // Slow motion: just a low drone under the falling notebook.
  add(tr, T.courtyard, pad([n('A1'), n('E2')], T.argue - T.courtyard + 0.4), 0.12);
  // The argument: hand drums, a pushing bass and stabs, getting busier.
  const roots = ['A1', 'A1', 'C2', 'A1', 'F1', 'F1', 'E1', 'E1'];
  for (let t = T.argue, k = 0; t < T.call; t += e, k++) {
    const x = (t - T.argue) / (T.call - T.argue);
    if (k % 2 === 0) add(tr, t, bass808(n(roots[(k / 2) % 8]), beat * 0.8), 0.3);
    add(tr, t + human(0.004), kebero(k % 4 === 0), 0.1 + 0.08 * x, -0.25);
    if (k % 4 === 2) add(tr, t, clap(), 0.06 + 0.06 * x);
    if (k % 8 === 3 || k % 8 === 6)
      add(tr, t, krar(n(['A4', 'C5', 'E5', 'F5'][(k >> 3) % 4]), 0.5, 0.6), 0.14, 0.3);
    add(tr, t + e / 2, hat(), 0.03 + 0.03 * x, 0.35);
  }
  // The call: a ticking pluck and a swelling drone, then nothing.
  for (let t = T.call; t < T.huss; t += beat) add(tr, t, krar(n('E5'), 0.3, 0.8), 0.07, 0.3);
  add(tr, T.call, pad([n('A1'), n('A2'), n('E3')], T.huss - T.call + 0.5), 0.1);
}

/** The AFTER groove: the reveal at T.reveal lands on a downbeat, 36 beats after T.after. */
const BEAT2 = (T.reveal - T.after) / 36;
const RIFF = [
  [0, 'A4', 2],
  [2, 'C#5', 1],
  [3, 'E5', 1],
  [4, 'D5', 2],
  [6, 'C#5', 1],
  [7, 'A4', 1],
  [8, 'E5', 2],
  [10, 'G#5', 1],
  [11, 'A5', 1],
  [12, 'G#5', 1],
  [13, 'E5', 1],
  [14, 'D5', 2],
];
const TUNE = [
  [0, 'E5', 3],
  [3, 'D5', 1],
  [4, 'C#5', 2],
  [6, 'A4', 2],
  [8, 'C#5', 2],
  [10, 'D5', 2],
  [12, 'E5', 4],
  [16, 'A5', 3],
  [19, 'G#5', 1],
  [20, 'E5', 2],
  [22, 'D5', 2],
  [24, 'C#5', 2],
  [26, 'D5', 2],
  [28, 'A4', 4],
];
const ROOTS2 = ['A1', 'A1', 'D2', 'E2'];

function after(tr) {
  // The phone's glow: a major chord swelling into the drop.
  add(tr, T.swell, pad([n('A3'), n('C#4'), n('E4'), n('A4')], T.after - T.swell + 0.4), 0.1);
  const e = BEAT2 / 2;
  const beats = Math.floor((T.end - T.after) / BEAT2);
  for (let b = 0; b < beats; b++) {
    const t = T.after + b * BEAT2;
    const inBar = b % 4;
    const bar = Math.floor(b / 4);
    const building = t >= T.build - 0.01 && t < T.reveal - 0.01;
    const tune = (t >= 40 && t < T.build) || t >= T.reveal;
    if (building) {
      // Hold the breath: pulse the root, let the drum roll lead.
      add(tr, t, bass808(n('E1'), BEAT2 * 0.5), 0.22);
      add(tr, t + e, bass808(n('E1'), BEAT2 * 0.5), 0.16);
      if (b % 4 === 0) add(tr, t, pad([n('E3'), n('G#3'), n('B3')], BEAT2 * 4), 0.07);
      continue;
    }
    // Krar riff, two bars.
    for (const [at, note, len] of RIFF) {
      const eighth = (bar % 2) * 8 + inBar * 2;
      for (const half of [0, 1]) {
        if (at === eighth + half)
          add(tr, t + half * e + human(0.004), krar(n(note), len * e + 0.6, 0.55), 0.2, -0.25);
      }
    }
    if (tune) {
      for (const [at, note, len] of TUNE) {
        const eighth = (bar % 4) * 8 + inBar * 2;
        for (const half of [0, 1]) {
          if (at === eighth + half) {
            add(tr, t + half * e + human(0.006), krar(n(note) * 2, len * e + 0.8, 0.35), 0.11, 0.3);
            add(
              tr,
              t + half * e,
              partials(
                n(note) * 2,
                [
                  [1, 1, 0.5],
                  [2, 0.2, 0.2],
                ],
                len * e + 0.5,
              ),
              0.045,
              0.3,
            );
          }
        }
      }
    }
    const root = ROOTS2[bar % 4];
    if (inBar === 0) add(tr, t, bass808(n(root), BEAT2 * 1.4), 0.4);
    if (inBar === 1) add(tr, t + e, bass808(n(root), BEAT2 * 0.6), 0.28);
    if (inBar === 2) add(tr, t, bass808(n(root), BEAT2 * 0.9), 0.34);
    if (inBar === 3) add(tr, t + e, bass808(hz(m(root) + 7), BEAT2 * 0.5), 0.26);
    add(tr, t + human(0.002), kick(), inBar === 0 ? 0.58 : 0.46);
    if (inBar === 2) add(tr, t + e * 1.5, kick(), 0.3);
    if (inBar === 1 || inBar === 3) {
      add(tr, t, clap(), 0.18, 0.05);
      add(tr, t, snare(), 0.05);
    }
    for (let k = 0; k < 4; k++)
      add(tr, t + (k * BEAT2) / 4 + human(0.003), hat(k === 2 && inBar === 3), k % 2 ? 0.045 : 0.07, 0.3);
    add(tr, t + e * 1.5, kebero(inBar % 2 === 0), 0.15, -0.3);
    if (inBar === 3) add(tr, t + e * 0.5, kebero(false), 0.11, -0.3);
  }
  add(tr, T.after, crash(), 0.14);
  add(tr, T.reveal, crash(2.6), 0.2);
  add(tr, T.shop, crash(), 0.1);
  // The end: one big chord, ringing out.
  add(tr, T.end, kick(), 0.6);
  add(tr, T.end, crash(3), 0.16);
  add(tr, T.end, pad([n('A3'), n('C#4'), n('E4'), n('A4')], T.total - T.end), 0.1);
  add(tr, T.end, bass808(n('A1'), 2.4), 0.4);
  for (const [i, note] of ['A4', 'C#5', 'E5', 'A5', 'C#6'].entries())
    add(tr, T.end + i * 0.07, krar(n(note), 2.6, 0.5), 0.18);
}

function music() {
  setSeed(4242);
  const tr = track(T.total);
  before(tr);
  reverb(tr, 0.14);
  // "ሁስ!": the music stops dead (and its room with it) until the phone lights up.
  const a = Math.round(T.huss * SR);
  const b = Math.round(T.swell * SR);
  const fade = Math.round(0.006 * SR);
  for (let i = a - fade; i < tr.n; i++) {
    const g = i < a ? (a - i) / fade : 0;
    tr.L[i] *= g;
    tr.R[i] *= g;
  }
  const rest = track(T.total);
  after(rest);
  reverb(rest, 0.12);
  for (let i = b; i < tr.n; i++) {
    tr.L[i] += rest.L[i];
    tr.R[i] += rest.R[i];
  }
  writeWav(out('music'), tr, -3, 1.2);
}

// ------------------------------------------------------------------ effects

function fx(name, seconds, draw, peak = -3, fadeOut) {
  const tr = track(seconds);
  draw(tr);
  writeWav(out(name), tr, peak, fadeOut ?? Math.min(0.08, seconds / 4));
}

/** Noise through a fixed band, with an envelope over time in seconds. */
function noise(seconds, lo, hi, env) {
  const nS = Math.round(seconds * SR);
  const o = new Float32Array(nS);
  const fl = 2 * Math.sin((Math.PI * hi) / SR);
  const fh = 2 * Math.sin((Math.PI * lo) / SR);
  let l1 = 0;
  let l2 = 0;
  for (let i = 0; i < nS; i++) {
    const x = rnd() * 2 - 1;
    l1 += fl * (x - l1);
    l2 += fh * (l1 - l2);
    o[i] = (l1 - l2) * env(i / SR);
  }
  return o;
}

const thud = (f0 = 90, len = 0.25) =>
  sweep(len, f0, f0 * 0.5, (x, t) => Math.exp(-t / (len / 3)) * Math.min(1, t / 0.002), Math.sqrt);

function step(wet = false) {
  const o = thud(110, 0.18);
  const s = noise(0.18, 300, wet ? 5000 : 2500, (t) => Math.exp(-t / (wet ? 0.05 : 0.02)));
  for (let i = 0; i < o.length; i++) o[i] = o[i] * 0.8 + s[i] * (wet ? 1.2 : 0.6);
  return o;
}

function effects() {
  setSeed(2222);
  // Rain: a steady hiss, close drops, the odd drip from the roof. It stops dead on "ሁስ!".
  fx(
    'rain',
    T.huss,
    (tr) => {
      add(
        tr,
        0,
        noise(T.huss, 900, 7000, (t) => Math.min(1, t / 0.6) * (0.8 + 0.2 * Math.sin(t * 0.7))),
        0.5,
        -0.2,
      );
      add(
        tr,
        0,
        noise(T.huss, 900, 7000, (t) => Math.min(1, t / 0.6) * (0.8 + 0.2 * Math.cos(t * 0.5))),
        0.5,
        0.2,
      );
      add(
        tr,
        0,
        noise(T.huss, 40, 300, (t) => Math.min(1, t / 0.6)),
        0.5,
      );
      for (let t = 0; t < T.huss - 0.1; t += 0.02 + rnd() * 0.05)
        add(
          tr,
          t,
          partials(2500 + rnd() * 3000, [[1, 1, 0.006]], 0.03, 0.0005),
          0.12 + rnd() * 0.12,
          rnd() * 2 - 1,
        );
    },
    -6,
    0.01,
  );
  fx('thunder', 3.4, (tr) => {
    add(
      tr,
      0,
      noise(0.3, 1500, 9000, (t) => Math.exp(-t / 0.05)),
      0.8,
    );
    add(
      tr,
      0.05,
      noise(3.3, 30, 260, (t) => Math.min(1, t / 0.15) * Math.exp(-t / 1.1) * (0.7 + 0.3 * Math.sin(t * 17))),
      1.6,
    );
  });
  fx('flick', 0.15, (tr) =>
    add(
      tr,
      0,
      noise(0.14, 2000, 7000, (t) => Math.exp(-t / 0.025) * Math.min(1, t / 0.003)),
      1,
    ),
  );
  fx('rustle', 0.55, (tr) =>
    add(
      tr,
      0,
      noise(0.55, 1200, 6000, (t) => Math.sin(Math.PI * (t / 0.55)) * (0.6 + 0.4 * Math.sin(t * 90))),
      1,
    ),
  );
  fx('wink', 0.5, (tr) =>
    add(
      tr,
      0,
      partials(
        2637,
        [
          [1, 1, 0.15],
          [2.01, 0.3, 0.08],
        ],
        0.45,
      ),
      0.6,
    ),
  );
  fx('steps', 0.9, (tr) => [0, 0.27, 0.54].forEach((t) => add(tr, t, step(), 0.8)));
  fx('steps-fast', 0.7, (tr) => [0, 0.14, 0.28, 0.42].forEach((t) => add(tr, t, step(), 0.7)));
  fx('steps-wet', 1.0, (tr) => [0, 0.3, 0.6].forEach((t) => add(tr, t, step(true), 0.8)));
  fx('door', 1.0, (tr) => {
    add(
      tr,
      0,
      sweep(
        0.6,
        320,
        520,
        (x) => Math.sin(Math.PI * x) * (0.6 + 0.4 * Math.sin(x * 140)),
        (x) => x + 0.05 * Math.sin(x * 40),
      ),
      0.25,
    );
    add(tr, 0.62, thud(80, 0.3), 0.9);
    add(
      tr,
      0.62,
      noise(0.2, 200, 2000, (t) => Math.exp(-t / 0.04)),
      0.6,
    );
  });
  fx('slowmo', 1.4, (tr) => {
    add(
      tr,
      0,
      bandNoise(
        1.4,
        (x) => 900 - 760 * x,
        0.5,
        (x) => Math.sin(Math.PI * x) ** 1.5,
      ),
      0.8,
    );
    add(
      tr,
      0,
      sweep(1.4, 70, 40, (x) => Math.sin(Math.PI * x)),
      0.6,
    );
  });
  // A splash heard in slow motion: low, long, with big bubbles.
  fx('splash', 1.6, (tr) => {
    add(
      tr,
      0,
      noise(1.4, 120, 2500, (t) => Math.min(1, t / 0.02) * Math.exp(-t / 0.35)),
      1.2,
    );
    add(tr, 0, thud(70, 0.5), 0.8);
    for (let k = 0; k < 9; k++) {
      const f = 180 + rnd() * 260;
      add(
        tr,
        0.15 + rnd() * 1.0,
        sweep(0.12, f, f * 1.8, (x) => Math.sin(Math.PI * x)),
        0.25,
      );
    }
  });
  fx('rummage', 1.9, (tr) => {
    for (let t = 0; t < 1.7; t += 0.08 + rnd() * 0.1)
      add(
        tr,
        t,
        noise(0.12, 1500, 6000, (s) => Math.sin(Math.PI * (s / 0.12))),
        0.5,
        rnd() - 0.5,
      );
    for (let k = 0; k < 5; k++)
      add(
        tr,
        rnd() * 1.6,
        partials(
          3000 + rnd() * 2000,
          [
            [1, 1, 0.05],
            [2.7, 0.4, 0.03],
          ],
          0.2,
          0.0005,
        ),
        0.3,
      );
  });
  fx('bang', 0.6, (tr) => {
    add(tr, 0, kick(), 1);
    add(
      tr,
      0,
      noise(0.3, 300, 4000, (t) => Math.exp(-t / 0.05)),
      0.8,
    );
    add(
      tr,
      0.01,
      partials(
        420,
        [
          [1, 1, 0.08],
          [2.3, 0.5, 0.05],
        ],
        0.3,
      ),
      0.3,
    );
  });
  fx('umbrella', 0.5, (tr) => {
    add(
      tr,
      0,
      bandNoise(
        0.35,
        (x) => 400 + 2400 * x,
        0.7,
        (x) => x ** 2,
      ),
      0.9,
    );
    add(
      tr,
      0.33,
      noise(0.15, 200, 3000, (t) => Math.exp(-t / 0.03)),
      1,
    );
  });
  // The phone: dialling, ringing (425 Hz, as in Ethiopia), buzzing, the operator's tones.
  fx('dial', 0.45, (tr) => {
    for (const [i, [a, b]] of [
      [697, 1209],
      [770, 1336],
      [852, 1477],
    ].entries()) {
      const tone = new Float32Array(Math.round(0.09 * SR));
      for (let k = 0; k < tone.length; k++)
        tone[k] = (Math.sin((2 * Math.PI * a * k) / SR) + Math.sin((2 * Math.PI * b * k) / SR)) * 0.5;
      add(tr, i * 0.14, tone, 0.6);
    }
  });
  fx('ring', 1.2, (tr) => {
    const tone = new Float32Array(Math.round(0.4 * SR));
    for (let k = 0; k < tone.length; k++)
      tone[k] = Math.sin((2 * Math.PI * 425 * k) / SR) * Math.min(1, k / 400, (tone.length - k) / 400);
    add(tr, 0, tone, 0.6);
    add(tr, 0.6, tone, 0.6);
  });
  fx('buzz', 0.9, (tr) => {
    const nS = Math.round(0.85 * SR);
    const o = new Float32Array(nS);
    for (let k = 0; k < nS; k++) {
      const t = k / SR;
      const on = t % 0.4 < 0.28 ? 1 : 0;
      o[k] =
        Math.tanh(3 * Math.sin(2 * Math.PI * 160 * t)) * on * (0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * t));
    }
    add(tr, 0, o, 0.5);
  });
  fx('beeps', 0.5, (tr) => {
    for (const [i, f] of [950, 1400, 1800].entries()) {
      const tone = new Float32Array(Math.round(0.11 * SR));
      for (let k = 0; k < tone.length; k++)
        tone[k] = Math.sin((2 * Math.PI * f * k) / SR) * Math.min(1, k / 200, (tone.length - k) / 200);
      add(tr, i * 0.13, tone, 0.5);
    }
  });
  // The glow: glitter rising, then the sweep into AFTER.
  fx('shimmer', 1.6, (tr) => {
    for (let k = 0; k < 16; k++) {
      const f = n('A5') * 2 ** ([0, 4, 7, 12, 16, 19][k % 6] / 12) * (k > 8 ? 2 : 1);
      add(
        tr,
        k * 0.08,
        partials(
          f,
          [
            [1, 1, 0.3],
            [2, 0.2, 0.1],
          ],
          0.7,
        ),
        0.18 + k * 0.01,
        Math.sin(k) * 0.6,
      );
    }
  });
  fx('riser', 1.4, (tr) => {
    add(tr, 0, riser(1.3), 0.9);
    add(
      tr,
      0,
      sweep(
        1.3,
        200,
        1200,
        (x) => x * x * 0.4,
        (x) => x * x,
      ),
      0.4,
    );
  });
  fx('sparkle', 1.6, (tr) => {
    for (const [i, note] of ['A5', 'C#6', 'E6', 'A6'].entries())
      add(
        tr,
        i * 0.05,
        partials(
          n(note),
          [
            [1, 1, 0.6],
            [2.01, 0.25, 0.2],
          ],
          1.4,
        ),
        0.3,
        -0.4 + i * 0.25,
      );
    add(tr, 0, crash(1.4), 0.15);
  });
  // AFTER's city: a soft hum, birds, a far-off taxi horn.
  fx(
    'birds',
    T.end - T.after,
    (tr) => {
      const len = T.end - T.after;
      add(
        tr,
        0,
        noise(len, 80, 900, (t) => Math.min(1, t / 1.5)),
        0.35,
      );
      for (let t = 0.3; t < len - 1; t += 0.6 + rnd() * 1.6) {
        const f = 2600 + rnd() * 1800;
        const chirps = 2 + Math.floor(rnd() * 3);
        for (let c = 0; c < chirps; c++)
          add(
            tr,
            t + c * 0.09,
            sweep(0.07, f, f * (1.2 + rnd() * 0.3), (x) => Math.sin(Math.PI * x)),
            0.12,
            rnd() * 1.6 - 0.8,
          );
      }
      for (const t of [4.5, 13]) {
        const tone = new Float32Array(Math.round(0.35 * SR));
        for (let k = 0; k < tone.length; k++)
          tone[k] =
            Math.tanh(2 * Math.sin((2 * Math.PI * 420 * k) / SR)) *
            Math.min(1, k / 300, (tone.length - k) / 300);
        add(tr, t, tone, 0.05, 0.7);
      }
    },
    -9,
    1.0,
  );
  fx('tap', 0.1, (tr) =>
    add(
      tr,
      0,
      partials(
        1800,
        [
          [1, 1, 0.012],
          [2.3, 0.4, 0.008],
        ],
        0.08,
        0.0005,
      ),
      1,
    ),
  );
  fx('drumroll', 1.8, (tr) => {
    let t = 0;
    while (t < 1.7) {
      const x = t / 1.7;
      add(tr, t, snare(), 0.2 + 0.6 * x * x, (rnd() - 0.5) * 0.3);
      t += 0.06 - 0.03 * x;
    }
  });
  // People cheering: a swell of voices (shaped noise), claps and whistles.
  fx('cheer', 2.6, (tr) => {
    for (const [lo, hi, g] of [
      [500, 1300, 0.9],
      [900, 2600, 0.6],
    ])
      add(
        tr,
        0,
        noise(
          2.5,
          lo,
          hi,
          (t) => Math.min(1, t / 0.15) * Math.exp(-t / 1.2) * (0.7 + 0.3 * Math.sin(t * 31)),
        ),
        g,
      );
    for (let k = 0; k < 40; k++) add(tr, rnd() * 2.2, clap(), 0.18, rnd() * 2 - 1);
    add(
      tr,
      0.3,
      sweep(0.5, 1800, 2600, (x) => Math.sin(Math.PI * x)),
      0.12,
      0.5,
    );
  });
}

music();
effects();
