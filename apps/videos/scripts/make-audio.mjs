/**
 * Makes the videos' sound from scratch: no samples, no downloads, so there is nobody else's
 * licence to follow. Everything here is ours.
 *
 *   node scripts/make-audio.mjs   → public/audio/{guide,promo}.wav, tap.wav, done.wav
 *
 * The music is played in time but not quantised: notes land a few milliseconds early or late and
 * a little louder or softer, the way a person plays (seeded, so every run is the same). The
 * melody stays in the major pentatonic, the scale of tizita in its major form, over a plain
 * I–vi–IV–V progression.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SR = 44100;
const OUT = join(import.meta.dirname, '../public/audio');
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ helpers

let seed = 20261224;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const human = (amount) => (rnd() * 2 - 1) * amount;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "E5" → midi. */
const m = (name) => 12 * (Number(name.slice(-1)) + 1) + NOTE[name[0]] + (name[1] === '#' ? 1 : 0);

function track(seconds) {
  const n = Math.ceil(seconds * SR);
  return { L: new Float32Array(n), R: new Float32Array(n), n };
}

/** Adds a mono voice into a stereo track at time t (s), panned -1..1. */
function add(tr, t, samples, gain, pan = 0) {
  const start = Math.round(t * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < samples.length; i++) {
    const j = start + i;
    if (j < 0 || j >= tr.n) continue;
    tr.L[j] += samples[i] * gl;
    tr.R[j] += samples[i] * gr;
  }
}

/** Sum of decaying sine partials: [ratio, amp, decaySeconds]. */
function partials(f, list, seconds, attack = 0.004) {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  for (const [ratio, amp, tau] of list) {
    const w = (2 * Math.PI * f * ratio) / SR;
    const ph = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / attack) * Math.exp(-t / tau);
      out[i] += amp * env * Math.sin(w * i + ph);
    }
  }
  return out;
}

const marimba = (f, len = 1.4) =>
  partials(
    f,
    [
      [1, 1, 0.42],
      [3.98, 0.22, 0.08],
      [9.9, 0.04, 0.025],
    ],
    len,
    0.002,
  );
const kalimba = (f, len = 1.8) =>
  partials(
    f,
    [
      [1, 1, 0.75],
      [2.01, 0.12, 0.3],
      [5.92, 0.09, 0.07],
    ],
    len,
    0.003,
  );
const bass = (f, len) =>
  partials(
    f,
    [
      [1, 1, len * 0.9],
      [2, 0.28, len * 0.4],
    ],
    len + 0.2,
    0.012,
  );

/** A soft pad: three detuned sines per note, slow in and out. */
function pad(freqs, seconds) {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  for (const f of freqs) {
    for (const d of [-0.0018, 0, 0.0021]) {
      const w = (2 * Math.PI * f * (1 + d)) / SR;
      const w2 = (2 * Math.PI * f * 2 * (1 + d)) / SR;
      const ph = rnd() * 6.28;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.9) * Math.min(1, (seconds - t) / 0.7);
        out[i] += (env * (Math.sin(w * i + ph) + 0.18 * Math.sin(w2 * i + ph))) / 3;
      }
    }
  }
  return out;
}

/** Noise, high-passed, with a short envelope: a shaker. */
function shaker(len = 0.07, tone = 0.86) {
  const n = Math.round(len * SR);
  const out = new Float32Array(n);
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < n; i++) {
    const x = rnd() * 2 - 1;
    const y = tone * (prevOut + x - prevIn);
    prevIn = x;
    prevOut = y;
    const t = i / SR;
    out[i] = y * Math.min(1, t / 0.006) * Math.exp(-t / (len / 3.2));
  }
  return out;
}

/** A soft kick: a sine falling from 110 Hz. */
function kick() {
  const n = Math.round(0.35 * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 44 + 70 * Math.exp(-t / 0.045);
    ph += (2 * Math.PI * f) / SR;
    out[i] = Math.sin(ph) * Math.exp(-t / 0.14) * Math.min(1, t / 0.002);
  }
  return out;
}

/** A hand clap: three quick noise bursts, then a short tail. */
function clap() {
  const n = Math.round(0.25 * SR);
  const out = new Float32Array(n);
  const s = shaker(0.25, 0.7);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const bursts = [0, 0.011, 0.023].reduce((a, b) => a + (t >= b ? Math.exp(-(t - b) / 0.006) : 0), 0);
    out[i] = s[i] * (0.5 * bursts + Math.exp(-t / 0.07));
  }
  return out;
}

/** A small room: four combs and two all-passes per side (Schroeder), mixed in quietly. */
function reverb(tr, wet = 0.18) {
  const combs = [1557, 1617, 1491, 1422];
  const aps = [225, 556];
  for (const [ch, spread] of [
    [tr.L, 0],
    [tr.R, 23],
  ]) {
    const outBuf = new Float32Array(tr.n);
    for (const len0 of combs) {
      const len = len0 + spread;
      const buf = new Float32Array(len);
      let idx = 0;
      let lp = 0;
      for (let i = 0; i < tr.n; i++) {
        const y = buf[idx];
        lp = y * 0.6 + lp * 0.4; // damping: the tail darkens like a real room
        buf[idx] = ch[i] + lp * 0.8;
        outBuf[i] += y / combs.length;
        idx = (idx + 1) % len;
      }
    }
    for (const len0 of aps) {
      const len = len0 + spread;
      const buf = new Float32Array(len);
      let idx = 0;
      for (let i = 0; i < tr.n; i++) {
        const b = buf[idx];
        const x = outBuf[i];
        buf[idx] = x + b * 0.5;
        outBuf[i] = b - x * 0.5;
        idx = (idx + 1) % len;
      }
    }
    for (let i = 0; i < tr.n; i++) ch[i] += outBuf[i] * wet;
  }
}

function writeWav(file, tr, peakDb = -3, fadeOut = 2.5) {
  const fadeN = Math.round(fadeOut * SR);
  let peak = 0;
  for (let i = 0; i < tr.n; i++) {
    const g = i > tr.n - fadeN ? (tr.n - i) / fadeN : 1;
    tr.L[i] = Math.tanh(tr.L[i] * g);
    tr.R[i] = Math.tanh(tr.R[i] * g);
    peak = Math.max(peak, Math.abs(tr.L[i]), Math.abs(tr.R[i]));
  }
  const gain = 10 ** (peakDb / 20) / (peak || 1);
  const data = Buffer.alloc(tr.n * 4);
  for (let i = 0; i < tr.n; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, tr.L[i] * gain)) * 32767), i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, tr.R[i] * gain)) * 32767), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, file), Buffer.concat([h, data]));
  console.log(`wrote public/audio/${file} (${(tr.n / SR).toFixed(1)} s)`);
}

// ------------------------------------------------------------------ the music

const CHORDS = [
  ['C3', ['C4', 'E4', 'G4']],
  ['A2', ['A3', 'C4', 'E4']],
  ['F2', ['F3', 'A3', 'C4']],
  ['G2', ['G3', 'B3', 'D4']],
];

/** The tune, in eighths per bar: [start, length, note]. Phrase A, its answer, A again, a close. */
const PHRASES = [
  [
    [0, 2, 'E5'],
    [2, 1, 'G5'],
    [3, 1, 'A5'],
    [4, 2, 'G5'],
    [6, 2, 'E5'],
  ],
  [
    [0, 3, 'C5'],
    [3, 1, 'D5'],
    [4, 4, 'E5'],
  ],
  [
    [0, 2, 'A5'],
    [2, 1, 'G5'],
    [3, 1, 'E5'],
    [4, 2, 'D5'],
    [6, 2, 'C5'],
  ],
  [[0, 6, 'D5']],
  [
    [0, 2, 'E5'],
    [2, 1, 'G5'],
    [3, 1, 'A5'],
    [4, 2, 'C6'],
    [6, 2, 'A5'],
  ],
  [
    [0, 3, 'G5'],
    [3, 1, 'E5'],
    [4, 4, 'G5'],
  ],
  [
    [0, 1, 'A5'],
    [1, 1, 'G5'],
    [2, 2, 'E5'],
    [4, 2, 'D5'],
    [6, 2, 'E5'],
  ],
  [[0, 6, 'D5']],
  [
    [0, 2, 'G5'],
    [2, 2, 'E5'],
    [4, 2, 'D5'],
    [6, 2, 'C5'],
  ],
  [
    [0, 4, 'E5'],
    [4, 2, 'D5'],
    [6, 2, 'C5'],
  ],
  [
    [0, 2, 'C5'],
    [2, 2, 'D5'],
    [4, 2, 'E5'],
    [6, 2, 'G5'],
  ],
  [
    [0, 3, 'D5'],
    [3, 1, 'E5'],
    [4, 4, 'C5'],
  ],
];

function song({ bpm, bars, melodyFrom, melodyTo, drums, file, arpEvery }) {
  const beat = 60 / bpm;
  const bar = beat * 4;
  const eighth = beat / 2;
  const tr = track(bars * bar + 3);
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const [root, chord] = CHORDS[b % 4];
    const last = b === bars - 1;
    // Pad under everything, quiet.
    add(
      tr,
      t0,
      pad(
        chord.map((n) => hz(m(n))),
        bar + 0.6,
      ),
      0.05,
    );
    // Bass: the root on 1, a push on the "and" of 3 (except at the very end).
    add(tr, t0 + human(0.006), bass(hz(m(root)), beat * 2.4), 0.32);
    if (!last && b >= 2) add(tr, t0 + eighth * 5 + human(0.008), bass(hz(m(root)), beat), 0.18);
    // Marimba arpeggio, up and back down.
    const shape = [0, 1, 2, 1, 0 + 3, 1, 2, 1];
    for (let k = 0; k < 8; k += arpEvery) {
      const note = shape[k] >= 3 ? m(chord[0]) + 12 : m(chord[shape[k]]);
      const accent = k === 0 ? 1 : k === 4 ? 0.8 : 0.6;
      add(
        tr,
        t0 + k * eighth + human(0.007),
        marimba(hz(note + 12)),
        0.075 * accent * (1 + human(0.15)),
        human(0.4),
      );
    }
    // The tune.
    if (b >= melodyFrom && b < melodyTo) {
      for (const [at, len, note] of PHRASES[(b - melodyFrom) % PHRASES.length]) {
        add(
          tr,
          t0 + at * eighth + human(0.01),
          kalimba(hz(m(note)), len * eighth + 1.2),
          0.15 * (1 + human(0.12)),
          0.15,
        );
      }
    }
    if (drums) {
      for (let k = 0; k < 4; k++) {
        if (b >= 1) add(tr, t0 + k * beat + human(0.003), kick(), k % 2 === 0 ? 0.42 : 0.3);
        if (b >= 2 && (k === 1 || k === 3)) add(tr, t0 + k * beat + human(0.006), clap(), 0.09, 0.1);
      }
      for (let k = 0; k < 16; k++) {
        if (b >= 1)
          add(
            tr,
            t0 + (k * beat) / 4 + human(0.004),
            shaker(),
            (k % 2 ? 0.05 : 0.028) * (1 + human(0.3)),
            0.35,
          );
      }
    } else {
      // Only a shaker on the off-beats, from the third bar.
      for (let k = 1; k < 8; k += 2) {
        if (b >= 2 && !last)
          add(tr, t0 + k * eighth + human(0.006), shaker(0.06), 0.03 * (1 + human(0.3)), 0.4);
      }
    }
  }
  // The final chord rings out.
  const end = bars * bar;
  add(
    tr,
    end,
    pad(
      ['C4', 'E4', 'G4'].map((n) => hz(m(n))),
      2.6,
    ),
    0.06,
  );
  add(tr, end + human(0.005), kalimba(hz(m('C5')), 2.6), 0.13);
  add(tr, end, bass(hz(m('C2')), 2.2), 0.3);
  reverb(tr, drums ? 0.14 : 0.22);
  writeWav(file, tr);
}

// The how-to guides: calm, about 62 s at 92 bpm (videos fade it out where they end).
song({ bpm: 92, bars: 24, melodyFrom: 4, melodyTo: 22, drums: false, file: 'guide.wav', arpEvery: 1 });
// The promo: brighter and with a beat, about 49 s.
seed = 4242;
song({ bpm: 108, bars: 22, melodyFrom: 2, melodyTo: 22, drums: true, file: 'promo.wav', arpEvery: 1 });

// ------------------------------------------------------------------ effects

/** A tap on glass: a very short tick with a little body under it. */
{
  const tr = track(0.12);
  const tick = partials(
    2600,
    [
      [1, 0.6, 0.006],
      [1.6, 0.25, 0.004],
    ],
    0.05,
    0.0004,
  );
  const body = partials(820, [[1, 0.5, 0.018]], 0.08, 0.001);
  const air = shaker(0.02, 0.9);
  add(tr, 0, tick, 0.7);
  add(tr, 0, body, 0.6);
  add(tr, 0, air, 0.25);
  writeWav('tap.wav', tr, -6, 0.02);
}

/** Something done (signed, paid, linked): two soft bell notes, a fifth apart. */
{
  const tr = track(1.6);
  const bell = (f) =>
    partials(
      f,
      [
        [1, 1, 0.5],
        [2.76, 0.18, 0.18],
        [5.4, 0.06, 0.07],
      ],
      1.4,
      0.003,
    );
  add(tr, 0, bell(hz(m('G5'))), 0.5, -0.15);
  add(tr, 0.11, bell(hz(m('C6'))), 0.55, 0.15);
  reverb(tr, 0.25);
  writeWav('done.wav', tr, -6, 0.4);
}
