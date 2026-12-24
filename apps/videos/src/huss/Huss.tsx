import type { ReactNode } from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { Mark } from '../kit/Cards';
import { FPS } from '../theme';
import { Defs } from './Block';
import { ABEBE, BROTHER, COLLECTOR, MOTHER, Person, SELAM, type PersonProps } from './Person';
import {
  AM,
  AppCalling,
  AppHome,
  AppPayments,
  Bedroom,
  CoinRain,
  Confetti,
  Hearts,
  INK,
  Moth,
  NewShoes,
  Notes,
  PhoneFace,
  PhoneSmall,
  RainCloud,
  Reel,
  Shop,
  Stage,
  StarRow,
  Street,
  Taxi,
  Tin,
  WIDE,
} from './Sets';
import { at, BEAT, CAPTIONS, SCENES, SOUNDS, TOTAL_BEATS, type Caption } from './timeline';

/**
 * "ሁስ!": a vertical TikTok promo. Abebe hides his savings under the mattress (his brother
 * spends them), loses his turn when the old ekub's collector switches her phone off, then joins
 * Digital Ekub: pays monthly, earns five stars, wins the live draw and opens his own shop.
 * Cut on a 120 bpm beat; big one-word Amharic captions pop on the beat.
 *
 * `music: false` renders the effects alone, so the TikTok trend sound can go on top.
 */
export function Huss({ music = true }: { music?: boolean }) {
  const f = useCurrentFrame();
  const b = f / BEAT;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Camera f={f}>{sceneAt(b, f)}</Camera>
      <Captions f={f} />
      <Flashes f={f} />
      {music && <Audio src={staticFile('audio/huss/music.wav')} volume={0.65} />}
      {SOUNDS.map(([beat, file, volume], i) => (
        <Sequence key={i} from={at(beat)} layout="none">
          <Audio src={staticFile(`audio/huss/${file}.wav`)} volume={volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

function sceneAt(b: number, f: number): ReactNode {
  if (b < SCENES.hook[1]) return <Hook f={f} />;
  if (b < SCENES.home[1]) return <Home f={f} />;
  if (b < SCENES.oldEkub[1]) return <OldEkub f={f} />;
  if (b < SCENES.digital[1]) return <Digital f={f} />;
  if (b < SCENES.draw[1]) return <DrawDay f={f} />;
  if (b < SCENES.shop[1]) return <ShopScene f={f} />;
  return <End f={f} />;
}

// ------------------------------------------------------------------ camera, captions, flashes

const CUTS = [4, 12, 16, 18, 20, 26, 28, 30, 32, 36, 38, 40, 44, 48, 54, 60, 72, 80, 88, 96];
const HUSS_BEATS = [18, 34];

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (f: number, a: number, z: number, curve = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, z], [0, 1], { easing: curve, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
/** A dip on every beat, for bobbing to the music. */
const pulse = (f: number) => Math.exp(-(f % BEAT) / 3.5);
const blinkAt = (f: number, offset = 0) => (f + offset) % 86 < 3;

/** Where the camera looks: a zoom on each bar, a whip on each cut, a shake on "ሁስ!". */
function Camera({ f, children }: { f: number; children: ReactNode }) {
  const b = f / BEAT;
  const lastCut = Math.max(...CUTS.filter((c) => c <= b), 0);
  const sinceCut = f - at(lastCut);
  const whip = lastCut > 0 ? Math.exp(-sinceCut / 3) : 0;
  const bar = Math.exp(-(f % (BEAT * 4)) / 6) * 0.025;
  let shakeX = 0;
  let shakeY = 0;
  let zoom = 1 + bar + whip * 0.14;
  let fx = 540;
  let fy = 960;
  for (const h of HUSS_BEATS) {
    const since = f - at(h);
    if (since >= 0 && since < at(2)) {
      const k = Math.exp(-since / 7);
      shakeX = Math.sin(since * 2.3) * 34 * k;
      shakeY = Math.cos(since * 3.1) * 26 * k;
      zoom = 1.55 + 0.25 * k;
      // Close on his face.
      fx = h === 18 ? 470 : 540;
      fy = h === 18 ? 1060 : 1160;
    }
  }
  const blur = whip * 10;
  return (
    <AbsoluteFill style={{ filter: blur > 0.4 ? `blur(${blur}px)` : undefined }}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <Defs />
        <g transform={`translate(${540 + shakeX} ${960 + shakeY}) scale(${zoom}) translate(${-fx} ${-fy})`}>
          {children}
        </g>
        <rect width="1080" height="1920" fill="url(#vignette)" />
      </svg>
    </AbsoluteFill>
  );
}

const TONES: Record<NonNullable<Caption['tone']>, { fill: string; stroke: string }> = {
  white: { fill: '#FFFFFF', stroke: INK },
  gold: { fill: '#FFC72C', stroke: INK },
  red: { fill: '#FF3B30', stroke: '#FFFFFF' },
  green: { fill: '#2BD47A', stroke: INK },
};

function Captions({ f }: { f: number }) {
  const b = f / BEAT;
  const i = CAPTIONS.findIndex(
    (c, k) => b >= c.beat && b < (c.until ?? CAPTIONS[k + 1]?.beat ?? TOTAL_BEATS),
  );
  if (i < 0) return null;
  const c = CAPTIONS[i]!;
  const since = f - at(c.beat);
  const s = spring({ frame: since, fps: FPS, config: { stiffness: 320, damping: 13, mass: 0.6 } });
  const tone = TONES[c.tone ?? 'white'];
  const size = c.size ?? 168;
  const tilt = (i % 2 ? 1 : -1) * 3 * (c.tone === 'red' ? 2 : 1);
  const wobble = c.tone === 'red' ? Math.sin(since * 1.7) * 6 * Math.exp(-since / 10) : 0;
  return (
    <AbsoluteFill style={{ alignItems: 'center', pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          top: c.y ?? 250,
          width: 1000,
          textAlign: 'center',
          fontFamily: AM,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1.1,
          color: tone.fill,
          WebkitTextStroke: `${Math.round(size / 9)}px ${tone.stroke}`,
          paintOrder: 'stroke fill',
          textShadow: `0 ${size / 16}px 0 rgba(0,0,0,0.35)`,
          transform: `scale(${0.2 + 0.8 * s}) rotate(${tilt + wobble}deg)`,
          opacity: Math.min(1, since / 2 + 0.3),
        }}
      >
        {c.text}
      </div>
    </AbsoluteFill>
  );
}

function Flashes({ f }: { f: number }) {
  const flashes: Array<[number, string, number]> = [
    ...HUSS_BEATS.map((h): [number, string, number] => [h, '#FF2D2D', 0.55]),
    [72, '#FFFFFF', 0.85],
    [96, '#FFFFFF', 0.6],
    [4, '#FFFFFF', 0.35],
    [36, '#FFFFFF', 0.35],
  ];
  let o = 0;
  let color = '#FFFFFF';
  for (const [beat, c, peak] of flashes) {
    const since = f - at(beat);
    if (since >= 0 && since < 12) {
      const v = peak * Math.exp(-since / 3);
      if (v > o) {
        o = v;
        color = c;
      }
    }
  }
  return o > 0.01 ? <AbsoluteFill style={{ background: color, opacity: o }} /> : null;
}

// ------------------------------------------------------------------ scenes

const lb = (f: number, start: number) => f / BEAT - start;

/** Abebe, with blinks and the beat dip already on. */
function Abebe(p: Partial<PersonProps> & { f: number; x: number; y: number }) {
  const { f, ...rest } = p;
  return <Person look={ABEBE} bob={pulse(f) * 8} blink={blinkAt(f)} scale={1.3} {...rest} />;
}

function Hook({ f }: { f: number }) {
  const land = at(0.6);
  const fall = interpolate(f, [0, land], [-900, 0], {
    easing: Easing.in(Easing.quad),
    extrapolateRight: 'clamp',
  });
  const squash = f >= land ? Math.exp(-(f - land) / 4) * Math.cos((f - land) / 2) : 0;
  const wave = 150 + Math.sin(f / 2.2) * 22;
  return (
    <Street>
      <Abebe
        f={f}
        x={540}
        y={1700 + fall}
        scale={1.42}
        mood={f < land ? 'shock' : 'grin'}
        squash={squash}
        armR={f > at(1) ? wave : 20}
        armL={f < land ? 150 : 8}
      />
    </Street>
  );
}

function Home({ f }: { f: number }) {
  const L = lb(f, 4);
  // 0–2 counting, 2–4 into the tin, 4–6 under the mattress, 6–8 he leaves,
  // 8–10 brother takes it, 10–12 new shoes, 12–14 the empty tin, 14–16 "ሁስ!".
  const lift =
    L >= 4 && L < 6
      ? ease(f, at(8), at(8.5)) * (1 - ease(f, at(9.5), at(10)))
      : L >= 9 && L < 10
        ? ease(f, at(13), at(13.4)) * (1 - ease(f, at(13.7), at(14)))
        : 0;
  const slide = ease(f, at(8.5), at(9.3));
  const tinUnder = L >= 4.5 && L < 9;
  const tinUnderX = interpolate(slide, [0, 1], [560, 760]);
  const tinUnderY = interpolate(slide, [0, 1], [1330, 1176]);
  const under = tinUnder ? <Tin x={tinUnderX} y={tinUnderY} scale={0.6} /> : null;

  let people: ReactNode = null;
  if (L < 2) {
    people = (
      <Abebe
        f={f}
        x={300}
        y={1680}
        mood="happy"
        armR={70}
        holdR={<Notes count={1 + Math.min(3, Math.floor(L * 2))} spread={1} />}
      />
    );
  } else if (L < 4) {
    const into = ease(f, at(6.3), at(6.7));
    people = (
      <Abebe
        f={f}
        x={300}
        y={1680}
        mood="grin"
        armR={55}
        holdR={
          <g>
            <Tin x={0} y={60} open />
            {into < 1 && (
              <g transform={`translate(0 ${-60 + into * 80}) scale(${1 - into * 0.6})`}>
                <Notes count={3} spread={0.5} />
              </g>
            )}
          </g>
        }
      />
    );
  } else if (L < 6) {
    people = (
      <Abebe
        f={f}
        x={330}
        y={1680}
        mood="sneaky"
        lookX={1}
        armR={L < 4.5 ? 55 : 30}
        holdR={L < 4.5 ? <Tin x={0} y={60} /> : undefined}
      />
    );
  } else if (L < 8) {
    const walk = ease(f, at(10.6), at(12), Easing.in(Easing.quad));
    people = (
      <Abebe
        f={f}
        x={330 + walk * 1000}
        y={1680}
        mood="wink"
        walk={walk > 0 ? f / 2.4 : undefined}
        armR={L < 6.6 ? 120 : 10}
      />
    );
  } else if (L < 10) {
    const inX = interpolate(f, [at(12), at(13)], [-260, 420], {
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.quad),
    });
    const has = L >= 9;
    people = (
      <Person
        look={BROTHER}
        x={inX}
        y={1690}
        scale={1.15}
        mood="sneaky"
        lookX={1}
        walk={L < 9 ? f / 3 : undefined}
        bob={pulse(f) * 6}
        armR={has ? 50 : 30}
        holdR={has ? <Tin x={0} y={60} /> : undefined}
        blink={blinkAt(f, 30)}
      />
    );
  } else if (L < 12) {
    people = (
      <g>
        <Tin x={760} y={1700} open />
        <Person
          look={BROTHER}
          x={420}
          y={1690 - Math.abs(Math.sin((f / BEAT) * Math.PI)) * 40}
          scale={1.15}
          mood="grin"
          armR={150}
          armL={40}
          holdR={<NewShoes />}
          bob={pulse(f) * 6}
        />
      </g>
    );
  } else {
    const shocked = L >= 12.5;
    const t = f - at(16.5);
    people = (
      <g>
        <Abebe
          f={f}
          x={460}
          y={1680}
          mood={shocked ? 'shock' : 'neutral'}
          lookY={1}
          armR={60}
          holdR={<Tin x={0} y={60} open />}
          tears={L >= 14 ? clamp01((L - 14) * 2) : 0}
        />
        {t > 0 && <Moth x={560 + t * 6} y={1240 - t * 14} flap={t} />}
        {L >= 14 && (
          // His brother, peeking in with the new shoes.
          <Person
            look={BROTHER}
            x={60}
            y={1700}
            scale={1.1}
            mood="sneaky"
            lookX={1}
            armR={40}
            holdR={<NewShoes />}
          />
        )}
      </g>
    );
  }
  return (
    <Bedroom lift={lift} under={under}>
      {people}
    </Bedroom>
  );
}

function OldEkub({ f }: { f: number }) {
  const L = lb(f, 20);
  if (L < 6) {
    const jump = L >= 4 ? Math.abs(Math.sin((f / BEAT) * Math.PI)) * 120 : 0;
    // Notes fly from Abebe to the collector on each payment.
    const pays = [20.5, 22, 22.5, 23];
    return (
      <Street>
        <Person
          look={COLLECTOR}
          x={780}
          y={1700}
          scale={1.25}
          flip
          mood={L >= 4 ? 'nervous' : 'smug'}
          lookX={L >= 4 ? -1 : 1}
          armR={50}
          holdR={<Ledger />}
          bob={pulse(f) * 5}
          blink={blinkAt(f, 40)}
        />
        <Abebe
          f={f}
          x={300}
          y={1700 - jump}
          mood={L >= 4 ? 'grin' : 'happy'}
          armR={L >= 4 ? 165 : 75}
          armL={L >= 4 ? 165 : 8}
          holdR={L < 4 ? <Notes count={2} /> : undefined}
        />
        {pays.map((p) => {
          const t = (f - at(p)) / 10;
          if (t < 0 || t > 1) return null;
          return (
            <g
              key={p}
              transform={`translate(${interpolate(t, [0, 1], [430, 690])} ${1170 - Math.sin(t * Math.PI) * 160}) rotate(${t * 360})`}
            >
              <Notes count={1} />
            </g>
          );
        })}
        {L >= 4 && <TurnBadge f={f} />}
      </Street>
    );
  }
  if (L < 8) {
    return (
      <Street>
        <g transform="translate(-160 380)">
          <Abebe
            f={f}
            x={420}
            y={1700}
            scale={1.9}
            mood="happy"
            lookX={1}
            armR={150}
            holdR={<PhoneSmall />}
          />
        </g>
        <PhoneFace x={810} y={1000} scale={0.85} rotate={6}>
          <AppCalling off={false} />
        </PhoneFace>
      </Street>
    );
  }
  if (L < 10) {
    const off = f >= at(28.3);
    return (
      <Street>
        <g transform="translate(120 380)">
          <Person
            look={COLLECTOR}
            x={420}
            y={1700}
            scale={1.9}
            mood="smug"
            lookX={1}
            armR={70}
            holdR={<PhoneSmall on={!off} />}
            blink={blinkAt(f, 10)}
          />
        </g>
        <PhoneFace x={270} y={1000} scale={0.85} rotate={-6}>
          <AppCalling off={off} />
        </PhoneFace>
      </Street>
    );
  }
  if (L < 12) {
    const x = interpolate(f, [at(30), at(32)], [-700, 1250]);
    return (
      <Street
        taxi={
          <g transform="translate(0 1290) scale(1.3) translate(0 -1290)">
            <Taxi x={x} y={1290} bounce={Math.sin(f / 2) * 3}>
              <svg x={110} y={-276} width={94} height={88} viewBox="0 0 94 88" overflow="hidden">
                <Person look={COLLECTOR} x={46} y={330} scale={0.5} mood="smug" shadow={false} />
              </svg>
            </Taxi>
          </g>
        }
      >
        <Abebe f={f} x={230} y={1760} scale={1.2} mood="shock" armR={85} lookX={1} />
      </Street>
    );
  }
  return (
    <Street>
      <Abebe
        f={f}
        x={540}
        y={1720}
        mood={L >= 14 ? 'cry' : 'sad'}
        tilt={-6}
        bob={10}
        armR={-4}
        armL={-4}
        lookY={1}
      />
      <RainCloud x={560} y={760} f={f} />
    </Street>
  );
}

/** The collector's notebook. */
function Ledger() {
  return (
    <g transform="translate(-50 -80)">
      <rect width="100" height="130" rx="6" fill="#3E2A1E" />
      <rect x="8" y="8" width="84" height="114" rx="4" fill="#F7F2E6" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M18 ${30 + i * 20}H82`} stroke="#9AA3AD" strokeWidth="3" />
      ))}
    </g>
  );
}

/** "His turn" on the calendar, circled. */
function TurnBadge({ f }: { f: number }) {
  const s = spring({ frame: f - at(24), fps: FPS, config: { stiffness: 260, damping: 12 } });
  return (
    <g transform={`translate(860 700) scale(${s * 0.8}) rotate(6)`}>
      <rect x="-120" y="-130" width="240" height="250" rx="16" fill="#FFFFFF" />
      <rect x="-120" y="-130" width="240" height="70" rx="16" fill="#C2452D" />
      <text x="0" y="-80" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="36" fill="#FFF">
        ጥቅምት
      </text>
      <text x="0" y="60" textAnchor="middle" fontFamily={WIDE} fontWeight="800" fontSize="110" fill={INK}>
        15
      </text>
      <circle cx="0" cy="22" r="80" fill="none" stroke="#E0344B" strokeWidth="10" />
    </g>
  );
}

function Digital({ f }: { f: number }) {
  const L = lb(f, 36);
  if (L < 2) {
    const inX = interpolate(f, [at(36), at(37)], [1300, 760], {
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.back(1.4)),
    });
    return (
      <Street>
        <Abebe f={f} x={320} y={1720} mood={L < 0.6 ? 'sad' : 'shock'} lookX={1} />
        <Person
          look={SELAM}
          x={inX}
          y={1720}
          scale={1.25}
          flip
          mood="grin"
          armR={80}
          holdR={<PhoneSmall />}
          bob={pulse(f) * 6}
          blink={blinkAt(f, 20)}
          lookX={-1}
        />
      </Street>
    );
  }
  if (L < 4) {
    return (
      <Street>
        <PhoneFace x={540} y={1150} scale={1.75} rotate={Math.sin(f / 10) * 2}>
          <AppHome joined={0} f={f} />
        </PhoneFace>
        <Sparkles f={f} x={540} y={1150} />
      </Street>
    );
  }
  if (L < 8) {
    const joined = f >= at(40.6) ? 1 : 0;
    const tap = f - at(40.3);
    return (
      <Street>
        <Abebe
          f={f}
          x={290}
          y={1740}
          mood={joined ? 'grin' : 'happy'}
          armR={70}
          holdR={<PhoneSmall />}
          lookX={1}
        />
        <PhoneFace x={760} y={960} scale={1.05} rotate={5}>
          <AppHome joined={joined} f={f} />
          {tap > 0 && tap < 12 && (
            <circle
              cx={150}
              cy={405}
              r={20 + tap * 4}
              fill="none"
              stroke={INK}
              strokeWidth="5"
              opacity={1 - tap / 12}
            />
          )}
        </PhoneFace>
      </Street>
    );
  }
  if (L < 12) {
    const paid = Math.min(4, Math.floor(L - 8) + 1);
    return (
      <Street>
        <PhoneFace x={540} y={1150} scale={1.75}>
          <AppPayments paid={paid} />
        </PhoneFace>
      </Street>
    );
  }
  if (L < 18) {
    const filled = Math.min(5, Math.floor(L - 12) + 1);
    const proud = L >= 16;
    return (
      <Street>
        <StarRow x={540} y={760} filled={filled} f={f} />
        <Abebe
          f={f}
          x={540}
          y={1760}
          mood={proud ? 'proud' : 'happy'}
          armR={proud ? 130 : 20}
          armL={proud ? 130 : 8}
          lookY={proud ? 0 : -1}
        />
      </Street>
    );
  }
  const five = f - at(56);
  const meet = ease(f, at(55), at(56), Easing.in(Easing.quad));
  return (
    <Street>
      <Abebe f={f} x={330 + meet * 40} y={1730} mood="grin" armR={60 + meet * 100} lookX={1} />
      <Person
        look={SELAM}
        x={760 - meet * 40}
        y={1730}
        scale={1.25}
        flip
        mood="grin"
        armR={60 + meet * 100}
        bob={pulse(f) * 6}
        lookX={-1}
      />
      {five >= 0 && five < 14 && <Burst x={545} y={760} t={five} />}
    </Street>
  );
}

/** A star-burst where two hands meet. */
function Burst({ x, y, t }: { x: number; y: number; t: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${0.5 + t / 8})`} opacity={1 - t / 14}>
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d="M0 -40L10 -120L-10 -120Z"
          fill={i % 2 ? '#FFC72C' : '#FFFFFF'}
          transform={`rotate(${i * 36})`}
        />
      ))}
    </g>
  );
}

function Sparkles({ f, x, y }: { f: number; x: number; y: number }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + f / 30;
        const r = 520 + Math.sin(f / 5 + i) * 40;
        const s = 0.6 + 0.5 * Math.abs(Math.sin(f / 6 + i));
        return (
          <path
            key={i}
            transform={`translate(${x + Math.cos(a) * r * 0.75} ${y + Math.sin(a) * r}) scale(${s})`}
            d="M0 -30L8 -8L30 0L8 8L0 30L-8 8L-30 0L-8 -8Z"
            fill="#FFC72C"
          />
        );
      })}
    </g>
  );
}

function DrawDay({ f }: { f: number }) {
  const L = lb(f, 60);
  const spin = clamp01((L - 2) / 10);
  // Lands on Abebe (index 5) after many turns, slowing like a real reel.
  // Starts on ሀና (2) and lands on አበበ (5) seven turns later, slowing like a real reel.
  const pos = 2 + 45 * (1 - (1 - spin) ** 3);
  const done = L >= 12;
  const dance = L >= 14;
  const up = Math.floor(f / BEAT) % 2 === 0;
  return (
    <Stage f={f}>
      <Reel x={540} y={930} pos={pos} done={done} />
      {done && <Confetti f={f - at(72)} />}
      <Abebe
        f={f}
        x={dance ? 540 : 250}
        y={dance ? 1890 - Math.abs(Math.sin((f / BEAT) * Math.PI)) * 60 : 1900}
        scale={dance ? 1.2 : 1.1}
        mood={done ? (L < 12.5 ? 'shock' : 'happy') : L >= 2 ? 'nervous' : 'grin'}
        lookY={done ? 0 : -1}
        lookX={done ? 0 : 1}
        armR={dance ? (up ? 165 : 40) : done ? 160 : 20}
        armL={dance ? (up ? 40 : 165) : done ? 160 : 8}
      />
      {L >= 13 && <CoinRain f={f - at(73)} />}
    </Stage>
  );
}

function ShopScene({ f }: { f: number }) {
  const L = lb(f, 80);
  const open = ease(f, at(80), at(81.4), Easing.inOut(Easing.cubic));
  const momIn = interpolate(f, [at(88), at(89.5)], [-300, 300], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  return (
    <Shop
      open={open}
      front={
        L >= 8 ? (
          <g>
            <Person
              look={MOTHER}
              x={momIn}
              y={1740}
              scale={1.15}
              mood="love"
              walk={f < at(89.5) ? f / 3 : undefined}
              armR={L >= 10 ? 120 + Math.sin(f / 4) * 10 : 10}
              bob={pulse(f) * 5}
            />
            {L >= 9.5 && <Hearts f={f - at(89.5)} x={420} y={1000} />}
          </g>
        ) : undefined
      }
    >
      <Abebe
        f={f}
        x={L >= 8 ? 640 : 540}
        y={1500}
        scale={1.2}
        mood={L >= 8 ? (L >= 10 ? 'proud' : 'love') : L >= 4 ? 'wink' : 'grin'}
        armR={L >= 4 && L < 8 ? 150 : 120}
        armL={L < 4 ? 120 : 10}
        lookX={L >= 8 ? -1 : 0}
        tears={L >= 11 ? 0.5 : 0}
      />
    </Shop>
  );
}

function End({ f }: { f: number }) {
  const s = spring({ frame: f - at(96), fps: FPS, config: { stiffness: 200, damping: 12 } });
  const l1 = spring({ frame: f - at(97), fps: FPS, config: { stiffness: 260, damping: 14 } });
  const l2 = spring({ frame: f - at(98), fps: FPS, config: { stiffness: 260, damping: 14 } });
  return (
    <g>
      <defs>
        <radialGradient id="end-bg" cx="0.5" cy="0.4" r="0.8">
          <stop offset="0" stopColor="#FFE38A" />
          <stop offset="1" stopColor="#F2B200" />
        </radialGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#end-bg)" />
      <CoinRain f={f - at(96) + 40} count={16} />
      <g transform={`translate(540 640) scale(${s}) rotate(${(1 - s) * -40})`}>
        <g transform="translate(-200 -200)">
          <svg width="400" height="400" viewBox="0 0 1024 1024">
            <Mark size={1024} turn={(f - at(96)) / 12} />
          </svg>
        </g>
      </g>
      <text
        x="540"
        y="1060"
        textAnchor="middle"
        fontFamily={AM}
        fontWeight="700"
        fontSize="118"
        fill={INK}
        transform={`translate(540 1020) scale(${l1}) translate(-540 -1020)`}
      >
        እቁብህ በስልክህ
      </text>
      <text
        x="540"
        y="1210"
        textAnchor="middle"
        fontFamily={WIDE}
        fontWeight="800"
        fontSize="96"
        fill={INK}
        transform={`translate(540 1180) scale(${l2}) translate(-540 -1180)`}
      >
        Digital Ekub
      </text>
      <Abebe f={f} x={250} y={1900} scale={0.95} mood="wink" armR={150 + Math.sin(f / 3) * 10} />
    </g>
  );
}
