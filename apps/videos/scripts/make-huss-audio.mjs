/**
 * Sound for the "ሁስ!" TikTok promo, made from scratch (no samples, nobody else's licence).
 *
 *   node scripts/make-huss-audio.mjs → public/audio/huss/music.wav and public/audio/huss/*.wav
 *
 * The music bed is 120 bpm (one beat = 15 frames at 30 fps), cut to the story: it drops out
 * at each "ሁስ!" so the TikTok trend sound can land there, builds under the draw, and rings out
 * on the end card. Its tune is a plucked krar-like lyre (Karplus–Strong) in the bati scale
 * (A C# D E G#), over a modern beat with a kebero-like hand drum. Effects are separate files so
 * the video can be rendered with or without the music.
 */
import { mkdirSync } from 'node:fs';
import {
  add,
  clap,
  hz,
  human,
  kick,
  m,
  pad,
  partials,
  reverb,
  rnd,
  setSeed,
  shaker,
  SR,
  track,
  writeWav,
} from './synth.mjs';

mkdirSync(new URL('../public/audio/huss/', import.meta.url), { recursive: true });
const out = (name) => `huss/${name}.wav`;

const BPM = 120;
const BEAT = 60 / BPM;
const TOTAL_BEATS = 104;

// ------------------------------------------------------------------ voices

/** A plucked string: Karplus–Strong, a little bright, like a krar. */
function krar(f, len = 1.2, bright = 0.5) {
  const n = Math.round(len * SR);
  const out = new Float32Array(n);
  const p = Math.max(2, Math.round(SR / f));
  const buf = new Float32Array(p);
  for (let i = 0; i < p; i++) buf[i] = rnd() * 2 - 1;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % p];
    const y = (a * (1 - bright * 0.5) + b * (1 + bright * 0.5)) * 0.4985;
    buf[idx] = y;
    out[i] = a * Math.min(1, i / 30);
    idx = (idx + 1) % p;
  }
  return out;
}

/** An 808-style bass: a sine that drops into its note, softly clipped. */
function bass808(f, len) {
  const n = Math.round(len * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const fr = f * (1 + 0.6 * Math.exp(-t / 0.03));
    ph += (2 * Math.PI * fr) / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / (len * 0.55));
    out[i] = Math.tanh(1.8 * Math.sin(ph)) * env;
  }
  return out;
}

/** A kebero-like hand drum: a low skin with a slap on top. */
function kebero(low = true) {
  const n = Math.round(0.3 * SR);
  const out = new Float32Array(n);
  let ph = 0;
  const f0 = low ? 120 : 210;
  const slap = shaker(0.05, 0.6);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * f0 * (1 + 0.5 * Math.exp(-t / 0.02))) / SR;
    out[i] = Math.sin(ph) * Math.exp(-t / (low ? 0.12 : 0.07)) + (slap[i] ?? 0) * 0.5;
  }
  return out;
}

const hat = (open = false) => shaker(open ? 0.22 : 0.045, 0.93);

/** A rising noise sweep into a hit. */
function riser(len) {
  const n = Math.round(len * SR);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / len / SR;
    const a = 0.02 + 0.5 * t * t;
    lp += (rnd() * 2 - 1 - lp) * a;
    out[i] = lp * t * t;
  }
  return out;
}

/** A snare: a short tone and noise. */
function snare() {
  const n = Math.round(0.22 * SR);
  const out = new Float32Array(n);
  const s = shaker(0.22, 0.75);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = s[i] * 0.9 + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t / 0.04) * 0.5;
  }
  return out;
}

/** A crash cymbal: bright noise with a long fade. */
function crash(len = 2.2) {
  const n = Math.round(len * SR);
  const out = new Float32Array(n);
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    const x = rnd() * 2 - 1;
    const y = 0.95 * (b + x - a);
    a = x;
    b = y;
    const t = i / SR;
    out[i] = y * Math.exp(-t / (len / 3.5)) * Math.min(1, t / 0.002);
  }
  return out;
}

// ------------------------------------------------------------------ the music bed

const A2 = hz(m('A2'));
/** Bass roots per bar of 4 beats, as midi. */
const ROOTS = [m('A1'), m('A1'), m('D2'), m('E2')];
/** The krar riff, two bars, in eighths: [eighth, note, length in eighths]. */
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
/** The tune that sits over the riff in the bright parts. */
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

const noteHz = (name) => hz(m(name));

/** Which beats the music is silent on (the "ሁስ!" drops and the phone going dead). */
const silent = (b) =>
  (b >= 17.5 && b < 20) || (b >= 28 && b < 30) || (b >= 33.5 && b < 36) || (b >= 71.5 && b < 72);
/** Sections, by beat. */
const section = (b) =>
  b < 4
    ? 'intro'
    : b < 36
      ? b >= 32
        ? 'sad'
        : 'groove'
      : b < 60
        ? 'bright'
        : b < 72
          ? 'build'
          : b < 96
            ? 'bright'
            : 'end';

function music() {
  setSeed(9090);
  const tr = track(TOTAL_BEATS * BEAT + 3);
  const e = BEAT / 2;
  for (let b = 0; b < TOTAL_BEATS; b++) {
    const t = b * BEAT;
    const sec = section(b);
    const inBar = b % 4;
    const bar = Math.floor(b / 4);
    if (silent(b)) continue;

    // Riff on every section but the sad one and the build's end.
    if (sec !== 'sad' && sec !== 'end') {
      for (const [at, note, len] of RIFF) {
        const eighthInRiff = (bar % 2) * 8 + inBar * 2;
        for (const half of [0, 1]) {
          if (at === eighthInRiff + half && !silent(b + half / 2)) {
            add(tr, t + half * e + human(0.004), krar(noteHz(note), len * e + 0.6, 0.55), 0.22, -0.25);
          }
        }
      }
    }
    // The tune in bright sections.
    if (sec === 'bright') {
      const eighthInTune = (bar % 4) * 8 + inBar * 2;
      for (const [at, note, len] of TUNE) {
        for (const half of [0, 1]) {
          if (at === eighthInTune + half) {
            add(tr, t + half * e + human(0.006), krar(noteHz(note) * 2, len * e + 0.8, 0.35), 0.13, 0.3);
            add(
              tr,
              t + half * e,
              partials(
                noteHz(note) * 2,
                [
                  [1, 1, 0.5],
                  [2, 0.2, 0.2],
                ],
                len * e + 0.5,
              ),
              0.05,
              0.3,
            );
          }
        }
      }
    }
    // Bass.
    const root = ROOTS[bar % 4];
    if (sec === 'sad') {
      if (inBar === 0) add(tr, t, pad([hz(m('A3')), hz(m('C4')), hz(m('E4'))], BEAT * 1.4), 0.06);
      if (inBar === 0) add(tr, t, bass808(hz(root), BEAT * 1.2), 0.3);
      continue;
    }
    if (sec !== 'intro' && sec !== 'end') {
      if (inBar === 0) add(tr, t, bass808(hz(root), BEAT * 1.4), 0.42);
      if (inBar === 1) add(tr, t + e, bass808(hz(root), BEAT * 0.6), 0.3);
      if (inBar === 2) add(tr, t, bass808(hz(root), BEAT * 0.9), 0.36);
      if (inBar === 3) add(tr, t + e, bass808(hz(root + 7), BEAT * 0.5), 0.28);
    }
    // Drums.
    if (sec === 'intro') {
      add(tr, t + e, hat(), 0.08, 0.3);
      if (inBar === 1 || inBar === 3) add(tr, t, clap(), 0.12);
      continue;
    }
    if (sec === 'build') {
      // A snare roll that gets faster toward the reveal.
      const per = b < 66 ? 2 : b < 69 ? 4 : 8;
      for (let k = 0; k < per; k++) add(tr, t + (k * BEAT) / per, snare(), 0.08 + ((b - 62) / 10) * 0.14);
      if (inBar === 0) add(tr, t, kick(), 0.5);
      continue;
    }
    if (sec === 'end') {
      if (b === 96) {
        add(tr, t, kick(), 0.6);
        add(tr, t, crash(3), 0.18);
        add(tr, t, pad([hz(m('A3')), hz(m('C#4')), hz(m('E4')), hz(m('A4'))], BEAT * 8), 0.09);
        add(tr, t, bass808(A2 / 2, BEAT * 6), 0.4);
        for (const [i, n] of ['A4', 'C#5', 'E5', 'A5'].entries())
          add(tr, t + i * 0.06, krar(noteHz(n), 3, 0.5), 0.2);
      }
      if (b > 96) add(tr, t + e, hat(), 0.05, 0.3);
      continue;
    }
    add(tr, t + human(0.002), kick(), inBar === 0 ? 0.62 : 0.5);
    if (inBar === 2) add(tr, t + e * 1.5, kick(), 0.32);
    if (inBar === 1 || inBar === 3) {
      add(tr, t, clap(), 0.2, 0.05);
      add(tr, t, snare(), 0.06);
    }
    for (let k = 0; k < 4; k++) {
      const open = k === 2 && inBar === 3;
      add(tr, t + (k * BEAT) / 4 + human(0.003), hat(open), (k % 2 ? 0.05 : 0.08) * (1 + human(0.2)), 0.3);
    }
    // Kebero on the off-beats: the Ethiopian push.
    add(tr, t + e * 1.5, kebero(inBar % 2 === 0), 0.16, -0.3);
    if (inBar === 3) add(tr, t + e * 0.5, kebero(false), 0.12, -0.3);
    // A crash on each section's first beat.
    if (b === 4 || b === 20 || b === 36 || b === 72 || b === 80) add(tr, t, crash(), 0.14);
  }
  // Risers into the big moments.
  for (const [into, len] of [
    [4, 2],
    [36, 1.5],
    [72, 4],
    [96, 2],
  ]) {
    add(tr, into * BEAT - len, riser(len), 0.22);
  }
  reverb(tr, 0.12);
  writeWav(out('music'), tr, -3, 2.2);
}

// ------------------------------------------------------------------ effects

function fx(name, seconds, draw, peak = -3) {
  const tr = track(seconds);
  draw(tr);
  writeWav(out(name), tr, peak, Math.min(0.08, seconds / 4));
}

/** A sweep: f(t) from f0 to f1 with an envelope, through a sine. */
function sweep(seconds, f0, f1, env, shape = (x) => x) {
  const n = Math.round(seconds * SR);
  const o = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    ph += (2 * Math.PI * (f0 + (f1 - f0) * shape(x))) / SR;
    o[i] = Math.sin(ph) * env(x, i / SR);
  }
  return o;
}

/** Noise through a band that moves: a whoosh, a scratch. */
function bandNoise(seconds, center, q, env) {
  const n = Math.round(seconds * SR);
  const o = new Float32Array(n);
  let low = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const f = 2 * Math.sin((Math.PI * Math.min(center(x), SR / 6)) / SR);
    const input = rnd() * 2 - 1;
    low += f * band;
    const high = input - low - q * band;
    band += f * high;
    o[i] = band * env(x);
  }
  return o;
}

function effects() {
  setSeed(777);
  fx('pop', 0.14, (tr) =>
    add(
      tr,
      0,
      sweep(
        0.12,
        500,
        1500,
        (x) => Math.exp(-x * 5) * Math.min(1, x * 60),
        (x) => Math.sqrt(x),
      ),
      0.8,
    ),
  );
  fx('whoosh', 0.45, (tr) =>
    add(
      tr,
      0,
      bandNoise(
        0.45,
        (x) => 300 + 2600 * x,
        0.6,
        (x) => Math.sin(Math.PI * x) ** 2,
      ),
      1,
    ),
  );
  fx('boom', 1.8, (tr) => {
    add(
      tr,
      0,
      sweep(
        1.6,
        90,
        32,
        (x, t) => Math.exp(-t / 0.5) * Math.min(1, t / 0.003),
        (x) => Math.sqrt(x),
      ),
      1,
    );
    add(tr, 0, crash(1.6), 0.25);
    add(tr, 0, kick(), 0.8);
  });
  fx('scratch', 0.5, (tr) =>
    add(
      tr,
      0,
      bandNoise(
        0.5,
        (x) => 500 + 1800 * Math.abs(Math.sin(x * Math.PI * 3)),
        0.25,
        (x) => Math.min(1, x * 30) * (1 - x),
      ),
      1,
    ),
  );
  fx('boing', 0.6, (tr) =>
    add(
      tr,
      0,
      sweep(
        0.6,
        220,
        520,
        (x) => Math.exp(-x * 3),
        (x) => x + 0.08 * Math.sin(x * 60),
      ),
      0.8,
    ),
  );
  fx('tiptoe', 0.9, (tr) => {
    for (const [i, n] of ['E3', 'G3', 'E3', 'B3'].entries()) add(tr, i * 0.2, krar(hz(m(n)), 0.4, 0.2), 0.7);
  });
  fx('grab', 0.3, (tr) =>
    add(
      tr,
      0,
      bandNoise(
        0.3,
        (x) => 900 + 5000 * x,
        0.5,
        (x) => Math.sin(Math.PI * x),
      ),
      1,
    ),
  );
  const clink = (f) =>
    partials(
      f,
      [
        [1, 1, 0.09],
        [2.76, 0.5, 0.05],
        [5.4, 0.3, 0.03],
        [8.9, 0.15, 0.02],
      ],
      0.35,
      0.0005,
    );
  fx('coin', 0.4, (tr) => add(tr, 0, clink(2400), 0.8));
  fx('coins', 3.2, (tr) => {
    for (let k = 0; k < 70; k++)
      add(tr, rnd() * 2.8, clink(1800 + rnd() * 1800), 0.25 + rnd() * 0.25, rnd() * 2 - 1);
  });
  fx('kaching', 1.2, (tr) => {
    add(
      tr,
      0,
      partials(
        1318,
        [
          [1, 1, 0.5],
          [2.01, 0.4, 0.3],
          [3, 0.2, 0.15],
        ],
        1.1,
      ),
      0.5,
    );
    add(
      tr,
      0.09,
      partials(
        1975,
        [
          [1, 1, 0.6],
          [2.01, 0.3, 0.3],
        ],
        1.1,
      ),
      0.45,
    );
    for (let k = 0; k < 8; k++) add(tr, 0.12 + rnd() * 0.3, clink(2000 + rnd() * 1500), 0.25);
  });
  fx('ding', 0.9, (tr) => {
    add(
      tr,
      0,
      partials(
        1046,
        [
          [1, 1, 0.35],
          [2, 0.3, 0.2],
        ],
        0.8,
      ),
      0.6,
    );
    add(
      tr,
      0.08,
      partials(
        1568,
        [
          [1, 1, 0.45],
          [2, 0.25, 0.2],
        ],
        0.8,
      ),
      0.6,
    );
  });
  fx('star', 0.7, (tr) => {
    for (const [i, f] of [2093, 2637, 3136].entries())
      add(tr, i * 0.04, partials(f, [[1, 1, 0.25]], 0.6), 0.5);
  });
  fx('poweroff', 0.9, (tr) => {
    add(tr, 0, partials(1200, [[1, 1, 0.01]], 0.05, 0.0005), 0.6);
    add(
      tr,
      0.05,
      sweep(
        0.8,
        900,
        60,
        (x) => (1 - x) ** 1.5,
        (x) => Math.sqrt(x),
      ),
      0.7,
    );
  });
  fx('ring', 1.6, (tr) => {
    for (const s of [0, 0.8]) {
      const n = Math.round(0.5 * SR);
      const o = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        o[i] =
          (Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 480 * t)) *
          0.5 *
          Math.min(1, t / 0.01, (0.5 - t) / 0.01);
      }
      add(tr, s, o, 0.5);
    }
  });
  fx('drumroll', 5.2, (tr) => {
    let t = 0;
    while (t < 5) {
      const x = t / 5;
      add(tr, t, snare(), 0.15 + 0.5 * x * x, (rnd() - 0.5) * 0.3);
      t += 0.09 - 0.05 * x;
    }
  });
  fx('reveal', 2.6, (tr) => {
    add(tr, 0, kick(), 1);
    add(tr, 0, crash(2.4), 0.5);
    for (const [i, n] of ['A4', 'C#5', 'E5', 'A5', 'C#6'].entries())
      add(tr, i * 0.03, krar(hz(m(n)), 2.2, 0.6), 0.35);
  });
  // "Ililil": a bright trill, the way people cheer at good news.
  fx('trill', 1.6, (tr) =>
    add(
      tr,
      0,
      sweep(
        1.5,
        1250,
        1300,
        (x, t) => (0.6 + 0.4 * Math.sin(2 * Math.PI * 11 * t)) * Math.min(1, x * 8) * (1 - x),
        (x) => x + 0.04 * Math.sin(x * 200),
      ),
      0.5,
    ),
  );
  fx('shutter', 1.1, (tr) => {
    const n = Math.round(1 * SR);
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const rattle = Math.max(0, Math.sin(2 * Math.PI * (22 + 18 * t) * t));
      o[i] = (rnd() * 2 - 1) * rattle * Math.min(1, t * 10) * (1 - t);
    }
    add(tr, 0, o, 0.7);
  });
  fx('aww', 1.8, (tr) => {
    for (const [i, n] of ['A4', 'C#5', 'E5', 'G#5', 'A5'].entries()) {
      add(
        tr,
        i * 0.07,
        partials(
          hz(m(n)),
          [
            [1, 1, 0.8],
            [2, 0.2, 0.3],
          ],
          1.6,
          0.01,
        ),
        0.35,
        -0.3 + i * 0.15,
      );
    }
  });
  fx('wahwah', 2.2, (tr) => {
    for (const [i, [f0, f1, len]] of [
      [311, 293, 0.4],
      [293, 277, 0.4],
      [277, 261, 0.4],
      [261, 220, 0.9],
    ].entries()) {
      const n = Math.round(len * SR);
      const o = new Float32Array(n);
      let ph = 0;
      for (let k = 0; k < n; k++) {
        const x = k / n;
        const vib = i === 3 ? 1 + 0.02 * Math.sin(2 * Math.PI * 6 * (k / SR)) : 1;
        ph += (2 * Math.PI * (f0 + (f1 - f0) * x) * vib) / SR;
        // A muted brass: a few odd and even harmonics, opening and closing.
        const wah = 0.5 + 0.5 * Math.sin(Math.PI * x);
        o[k] =
          (Math.sin(ph) + 0.5 * wah * Math.sin(2 * ph) + 0.3 * wah * Math.sin(3 * ph)) *
          Math.min(1, x * 20, (1 - x) * 10);
      }
      add(tr, [0, 0.42, 0.84, 1.26][i], o, 0.5);
    }
  });
  fx('sting', 2.4, (tr) => {
    add(tr, 0, crash(2.2), 0.3);
    for (const [i, n] of ['A3', 'E4', 'A4', 'C#5', 'E5'].entries())
      add(tr, i * 0.02, krar(hz(m(n)), 2.2, 0.6), 0.32);
    add(tr, 0, pad([hz(m('A3')), hz(m('C#4')), hz(m('E4'))], 2.2), 0.08);
  });
}

music();
effects();
