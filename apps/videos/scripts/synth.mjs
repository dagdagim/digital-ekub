/**
 * The synthesizer the videos' sound is made with: sine partials, filtered noise, a small
 * Schroeder reverb and a 16-bit WAV writer. No samples, so there is nobody else's licence.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SR = 44100;
const OUT = join(import.meta.dirname, '../public/audio');
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ helpers

let seed = 20261224;
/** Restarts the seeded random numbers, so each piece is the same on every run. */
export const setSeed = (value) => {
  seed = value;
};
export const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
export const human = (amount) => (rnd() * 2 - 1) * amount;
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "E5" → midi. */
export const m = (name) => 12 * (Number(name.slice(-1)) + 1) + NOTE[name[0]] + (name[1] === '#' ? 1 : 0);

export function track(seconds) {
  const n = Math.ceil(seconds * SR);
  return { L: new Float32Array(n), R: new Float32Array(n), n };
}

/** Adds a mono voice into a stereo track at time t (s), panned -1..1. */
export function add(tr, t, samples, gain, pan = 0) {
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
export function partials(f, list, seconds, attack = 0.004) {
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

export const marimba = (f, len = 1.4) =>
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
export const kalimba = (f, len = 1.8) =>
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
export const bass = (f, len) =>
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
export function pad(freqs, seconds) {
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
export function shaker(len = 0.07, tone = 0.86) {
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
export function kick() {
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
export function clap() {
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
export function reverb(tr, wet = 0.18) {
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

// ------------------------------------------------------------------ instruments (shared by the TikTok videos)

/** A plucked string: Karplus–Strong, a little bright, like a krar. */
export function krar(f, len = 1.2, bright = 0.5) {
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
export function bass808(f, len) {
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
export function kebero(low = true) {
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

export const hat = (open = false) => shaker(open ? 0.22 : 0.045, 0.93);

/** A rising noise sweep into a hit. */
export function riser(len) {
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
export function snare() {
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
export function crash(len = 2.2) {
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

/** A sweep: f(t) from f0 to f1 with an envelope, through a sine. */
export function sweep(seconds, f0, f1, env, shape = (x) => x) {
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
export function bandNoise(seconds, center, q, env) {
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

export function writeWav(file, tr, peakDb = -3, fadeOut = 2.5) {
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
