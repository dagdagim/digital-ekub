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
import {
  add,
  bass,
  clap,
  hz,
  human,
  kalimba,
  kick,
  m,
  marimba,
  pad,
  partials,
  reverb,
  setSeed,
  shaker,
  track,
  writeWav,
} from './synth.mjs';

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
setSeed(4242);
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
