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
import { Cube, Defs, shade } from '../huss/Block';
import {
  AM,
  AppHome,
  CoinRain,
  Confetti,
  Hearts,
  NewShoes,
  Notes,
  PhoneFace,
  PhoneSmall,
  Shop,
  WIDE,
} from '../huss/Sets';
import {
  ABEBE,
  BROTHER,
  COLLECTOR,
  ELDER,
  MOTHER,
  Person2,
  SELAM,
  TIGIST,
  type Limb,
  type Look,
  type Person2Props,
} from './Person2';
import {
  CafeStreet,
  CafeTable,
  Calling,
  Chair,
  Courtyard,
  DrawScreen,
  Handbag,
  IncomingCall,
  NightRoom,
  NightStreet,
  Notebook,
  Notification,
  PayScreen,
  RainLayer,
  SittingRoom,
  Splash,
  TrustCard,
  Umbrella,
  WarmLight,
  Yard,
} from './Sets2';
import {
  AFTER_START,
  BEFORE_END,
  FPS2,
  LINES2,
  SC,
  SFX2,
  talkOf,
  visemeAt,
  WHIPS,
  type SceneId,
  type Who,
} from './timeline';

/**
 * "Life BEFORE vs AFTER Digital Ekub": a 60-second TikTok skit with talking characters.
 *
 * BEFORE (grey, rainy): Abebe's brother takes the money under his mattress, the old ekub's
 * collector loses her notebook, the meeting argues whose turn it is, and she switches her
 * phone off. "ሁስ!" — freeze. AFTER (warm, golden): Selam shows him the app; he joins and pays
 * on his phone, earns five stars, wins the live draw and opens his shop.
 *
 * `voices` adds the Amharic dialogue, `music` the score (ducked under the dialogue); the
 * effects are always on. Subtitles show every line either way.
 */
export function HussV2({ voices = true, music = true }: { voices?: boolean; music?: boolean }) {
  const f = useCurrentFrame();
  const T = f / FPS2;
  const scene = sceneAt(T);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Graded T={T}>
        <Whip T={T}>{renderScene(scene, T)}</Whip>
      </Graded>
      <Grain f={f} T={T} />
      <Chips T={T} />
      <Punch T={T} />
      <Subtitles T={T} />
      <Flash T={T} />
      {music && <Audio src={staticFile('audio/huss2/music.wav')} volume={(fr) => musicVolume(fr / FPS2)} />}
      {voices &&
        LINES2.map((l) => (
          <Sequence key={l.id} from={Math.round(l.at * FPS2)} layout="none">
            <Audio
              src={staticFile(`audio/huss2/voice/${l.id}.wav`)}
              volume={VOICE_GAIN * (l.who === 'narrator' ? 0.92 : 1)}
            />
          </Sequence>
        ))}
      {SFX2.map(([at, file, volume], i) => (
        <Sequence key={i} from={Math.round(at * FPS2)} layout="none">
          <Audio src={staticFile(`audio/${file}.wav`)} volume={volume * SFX_GAIN} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

/** Mix levels, set so voices, effects and music together stay below clipping. */
const VOICE_GAIN = 0.86;
const SFX_GAIN = 0.7;

function sceneAt(T: number): SceneId {
  const ids = Object.keys(SC) as SceneId[];
  return ids.find((id) => T >= SC[id][0] && T < SC[id][1]) ?? 'end';
}

function renderScene(id: SceneId, T: number): ReactNode {
  switch (id) {
    case 'bedroom':
      return <Bedroom T={T} />;
    case 'courtyard':
      return <Meeting T={T} />;
    case 'call':
      return <Call T={T} />;
    case 'huss':
      return <Freeze T={T} />;
    case 'glow':
      return <Glow T={T} />;
    case 'selam':
      return <Selam T={T} />;
    case 'app':
      return <JoinPay T={T} />;
    case 'stars':
      return <Stars T={T} />;
    case 'draw':
      return <Draw T={T} />;
    case 'shop':
      return <ShopScene T={T} />;
    case 'end':
      return <EndCard T={T} />;
  }
}

// ------------------------------------------------------------------ helpers

const io = Easing.inOut(Easing.cubic);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** 0→1 between a and b, eased. */
const ramp = (T: number, a: number, b: number, curve = io) =>
  interpolate(T, [a, b], [0, 1], { easing: curve, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

/** Keyframes [time, value]: eased between, held outside. */
function kf(T: number, keys: Array<[number, number]>): number {
  if (T <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!;
    const [t0, v0] = keys[i - 1]!;
    if (T <= t1) return v0 + (v1 - v0) * io(clamp01((T - t0) / Math.max(1e-6, t1 - t0)));
  }
  return keys[keys.length - 1]![1];
}

/** Limb keyframes. */
function limb(T: number, keys: Array<[number, number, number]>): Limb {
  return {
    s: kf(
      T,
      keys.map(([t, s]) => [t, s]),
    ),
    e: kf(
      T,
      keys.map(([t, , e]) => [t, e]),
    ),
  };
}

const blinkAt = (T: number, seed: number) => (Math.floor(T * 30) + seed) % 97 < 3;
const SEED: Record<Who, number> = {
  abebe: 0,
  brother: 31,
  collector: 57,
  member1: 13,
  member2: 71,
  selam: 43,
  mother: 22,
  narrator: 0,
  operator: 0,
};

/** A person who talks when their lines play, and blinks. */
function Actor({
  who,
  look,
  T,
  ...rest
}: Partial<Person2Props> & { who: Who; look: Look; T: number; x: number; y: number }) {
  return (
    <Person2
      look={look}
      talk={talkOf(who, T)}
      viseme={visemeAt(T)}
      blink={blinkAt(T, SEED[who])}
      bob={Math.sin(T * 2.2 + SEED[who]) * 3}
      {...rest}
    />
  );
}

interface CamKey {
  t: number;
  x: number;
  y: number;
  z: number;
  r?: number;
}

/** The camera on a scene: looks at (x, y) with zoom z, between keyframes; plus shake. */
function Cam({
  T,
  keys,
  shake = 0,
  children,
}: {
  T: number;
  keys: CamKey[];
  shake?: number;
  children: ReactNode;
}) {
  const x = kf(
    T,
    keys.map((k) => [k.t, k.x]),
  );
  const y = kf(
    T,
    keys.map((k) => [k.t, k.y]),
  );
  const z = kf(
    T,
    keys.map((k) => [k.t, k.z]),
  );
  const r = kf(
    T,
    keys.map((k) => [k.t, k.r ?? 0]),
  );
  // Handheld: a slow drift, and a shake when asked.
  const hx = Math.sin(T * 1.3) * 5 + Math.sin(T * 23) * shake * 14;
  const hy = Math.cos(T * 1.1) * 4 + Math.cos(T * 29) * shake * 12;
  return (
    <g
      transform={`translate(${540 + hx} ${960 + hy}) rotate(${r + Math.sin(T * 0.9) * 0.25}) scale(${z}) translate(${-x} ${-y})`}
    >
      {children}
    </g>
  );
}

/** Whip pans on cuts: the new shot slides in with a horizontal motion blur. */
function Whip({ T, children }: { T: number; children: ReactNode }) {
  const cuts = [...WHIPS, ...Object.values(SC).map(([a]) => a)].filter(
    (c) => c > 0 && c !== SC.huss[0] && c !== SC.end[0],
  );
  const last = Math.max(-1, ...cuts.filter((c) => c <= T));
  const since = T - last;
  const k = last >= 0 && since < 0.22 ? (1 - since / 0.22) ** 2 : 0;
  const blur = k * 46;
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920">
      <Defs />
      <defs>
        <filter id="whip" x="-10%" y="0" width="120%" height="100%">
          <feGaussianBlur stdDeviation={`${blur} 0`} />
        </filter>
        <filter id="soft" x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <g transform={`translate(${k * 520} 0)`} filter={blur > 1 ? 'url(#whip)' : undefined}>
        {children}
      </g>
    </svg>
  );
}

/** BEFORE is cold, grey and dim; AFTER warm, saturated and glowing. The glow scene crosses. */
function Graded({ T, children }: { T: number; children: ReactNode }) {
  const warm = ramp(T, AFTER_START - 0.3, AFTER_START + 0.25);
  const glow = T >= SC.glow[0] && T < AFTER_START ? ramp(T, SC.glow[0], AFTER_START) : 0;
  const freeze = T >= SC.huss[0] && T < SC.huss[1];
  const sat = freeze ? 0 : 0.32 + glow * 0.5 + warm * 0.92;
  const con = freeze ? 1.35 : 1.08 - warm * 0.03;
  const bri = freeze ? 0.95 : 0.86 + warm * 0.18;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: `saturate(${sat}) contrast(${con}) brightness(${bri})` }}>
        {children}
      </AbsoluteFill>
      {/* Cold blue cast before, warm gold after. */}
      <AbsoluteFill
        style={{ background: 'rgb(60, 90, 130)', mixBlendMode: 'soft-light', opacity: (1 - warm) * 0.55 }}
      />
      <AbsoluteFill
        style={{
          background: 'linear-gradient(180deg, rgba(255,170,70,1) 0%, rgba(255,120,50,1) 100%)',
          mixBlendMode: 'soft-light',
          opacity: warm * 0.42,
        }}
      />
      {warm > 0.01 && T < SC.end[0] && (
        <AbsoluteFill style={{ opacity: warm }}>
          <svg width={1080} height={1920} viewBox="0 0 1080 1920">
            <WarmLight f={T * 30} />
          </svg>
        </AbsoluteFill>
      )}
      {freeze && (
        <AbsoluteFill
          style={{
            background: 'radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 45%, rgba(170,0,0,0.55) 100%)',
          }}
        />
      )}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) ${55 + warm * 10}%, rgba(0,0,0,${0.55 - warm * 0.25}) 100%)`,
        }}
      />
    </AbsoluteFill>
  );
}

/** Film grain: a noise tile, repeated, moved every frame. */
function Grain({ f, T }: { f: number; T: number }) {
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url(${staticFile('huss2/grain.png')})`,
        backgroundRepeat: 'repeat',
        backgroundPosition: `${(f * 7919) % 256}px ${(f * 104729) % 256}px`,
        mixBlendMode: 'overlay',
        opacity: T < BEFORE_END ? 0.2 : 0.1,
      }}
    />
  );
}

/** Music level: lower under dialogue, quick to dip, slower to come back. */
function musicVolume(t: number): number {
  let d = 0;
  for (const l of LINES2) {
    const a = l.at - 0.15;
    const z = l.at + l.dur + 0.4;
    if (t < a || t > z) continue;
    const up = clamp01((t - a) / 0.15);
    const down = clamp01((z - t) / 0.4);
    d = Math.max(d, Math.min(up, down));
  }
  const base = t < BEFORE_END ? 0.55 : 0.5;
  return base * (1 - 0.66 * d);
}

// ------------------------------------------------------------------ overlays

const NAMES: Record<Who, [string, string]> = {
  narrator: ['ተራኪ', '#B9C4D0'],
  abebe: ['አበበ', '#2BD47A'],
  brother: ['ወንድሙ', '#FF6B5E'],
  collector: ['እትዬ ዘነቡ', '#E58BD0'],
  member1: ['አቶ ቀበደ', '#E0B080'],
  member2: ['ትግስት', '#4FD1D9'],
  operator: ['ስልክ', '#B9C4D0'],
  selam: ['ሰላም', '#FFB347'],
  mother: ['እናቱ', '#FFE08A'],
};

/** Amharic subtitles for every line, kept above TikTok's caption area and left of its buttons. */
function Subtitles({ T }: { T: number }) {
  const on = LINES2.filter((l) => T >= l.at - 0.05 && T < l.at + l.dur + 0.3).slice(-2);
  if (!on.length) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 50,
        width: 850,
        bottom: 430,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 14,
      }}
    >
      {on.map((l) => {
        const age = T - l.at + 0.05;
        const out = l.at + l.dur + 0.3 - T;
        const o = Math.min(1, age / 0.12, out / 0.15);
        const [name, color] = NAMES[l.who];
        return (
          <div
            key={l.id}
            style={{
              opacity: o,
              transform: `translateY(${(1 - Math.min(1, age / 0.15)) * 14}px)`,
              background: 'rgba(10,12,16,0.72)',
              borderRadius: 26,
              padding: '14px 26px 18px',
              maxWidth: 850,
              textAlign: 'center',
              fontFamily: AM,
              boxShadow: '0 6px 24px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ fontSize: 30, fontWeight: 700, color, letterSpacing: 1, marginBottom: 4 }}>
              {name}
            </div>
            <div style={{ fontSize: 50, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.25 }}>{l.text}</div>
          </div>
        );
      })}
    </div>
  );
}

/** "በፊት" / "በኋላ" tags in the corner, like a skit's labels. */
function Chips({ T }: { T: number }) {
  if (T >= SC.huss[0] && T < SC.selam[0]) return null;
  if (T >= SC.end[0]) return null;
  const before = T < BEFORE_END;
  const since = before ? T : T - SC.selam[0];
  const s = spring({ frame: since * 30, fps: 30, config: { damping: 14, stiffness: 180 } });
  return (
    <div
      style={{
        position: 'absolute',
        left: 50,
        top: 190,
        transform: `scale(${s})`,
        transformOrigin: 'left center',
        background: before ? 'rgba(30,36,46,0.85)' : '#FFC72C',
        color: before ? '#D8DEE8' : '#16181D',
        fontFamily: AM,
        fontWeight: 700,
        fontSize: 40,
        padding: '10px 26px 14px',
        borderRadius: 40,
        boxShadow: '0 6px 18px rgba(0,0,0,0.3)',
      }}
    >
      <span
        style={{
          display: 'inline-block',
          width: 18,
          height: 18,
          borderRadius: 9,
          marginRight: 14,
          verticalAlign: 'middle',
          background: before ? '#7C8BA0' : '#16181D',
        }}
      />
      {before ? 'ከዲጂታል እቁብ በፊት' : 'ከዲጂታል እቁብ በኋላ'}
    </div>
  );
}

/** The big captions: "ሁስ!" on the freeze, and the turn into AFTER. */
function Punch({ T }: { T: number }) {
  const items: Array<{
    at: number;
    until: number;
    text: string;
    size: number;
    top: number;
    fill: string;
    stroke: string;
    tilt: number;
  }> = [
    { at: 25.9, until: 27.7, text: 'ሁስ!', size: 300, top: 250, fill: '#FF3B30', stroke: '#FFFFFF', tilt: -6 },
    {
      at: 26.25,
      until: 27.7,
      text: 'ከዲጂታል እቁብ በፊት',
      size: 86,
      top: 640,
      fill: '#FFFFFF',
      stroke: '#16181D',
      tilt: 2,
    },
    {
      at: 28.15,
      until: 29.6,
      text: 'ከዲጂታል እቁብ በኋላ',
      size: 92,
      top: 300,
      fill: '#FFC72C',
      stroke: '#16181D',
      tilt: -2,
    },
  ];
  return (
    <>
      {items
        .filter((c) => T >= c.at && T < c.until)
        .map((c) => {
          const since = (T - c.at) * 30;
          const s = spring({ frame: since, fps: 30, config: { stiffness: 320, damping: 12, mass: 0.6 } });
          const wob = c.text === 'ሁስ!' ? Math.sin(since * 1.6) * 7 * Math.exp(-since / 9) : 0;
          return (
            <div
              key={c.text}
              style={{
                position: 'absolute',
                top: c.top,
                left: 40,
                width: 1000,
                textAlign: 'center',
                fontFamily: AM,
                fontWeight: 700,
                fontSize: c.size,
                lineHeight: 1.1,
                color: c.fill,
                WebkitTextStroke: `${Math.round(c.size / 10)}px ${c.stroke}`,
                paintOrder: 'stroke fill',
                textShadow: `0 ${c.size / 14}px 0 rgba(0,0,0,0.4)`,
                transform: `scale(${0.2 + 0.8 * s}) rotate(${c.tilt + wob}deg)`,
              }}
            >
              {c.text}
            </div>
          );
        })}
    </>
  );
}

function Flash({ T }: { T: number }) {
  const flashes: Array<[number, string, number, number]> = [
    [25.9, '#FF2D2D', 0.6, 0.1],
    [29.55, '#FFF3C8', 1, 0.18],
    [48.0, '#FFFFFF', 0.8, 0.12],
    [11.05, '#E8F0FF', 0.5, 0.08],
    [57.3, '#FFF3C8', 0.6, 0.12],
  ];
  let o = 0;
  let color = '#FFF';
  for (const [at, c, peak, tau] of flashes) {
    const since = T - at;
    if (since >= 0 && since < tau * 6) {
      const v = peak * Math.exp(-since / tau);
      if (v > o) {
        o = v;
        color = c;
      }
    }
  }
  return o > 0.01 ? <AbsoluteFill style={{ background: color, opacity: o }} /> : null;
}

// ------------------------------------------------------------------ BEFORE: the mattress

function Bedroom({ T }: { T: number }) {
  // Shots: counting (0–4.4), hiding it (4.4–6.1), he leaves (6.1–6.85),
  // the brother (6.85–10.3), the empty bed (10.3–12.2).
  const lightning = Math.max(
    Math.exp(-Math.max(0, T - 0.05) / 0.12) * (T < 0.6 ? 1 : 0),
    T >= 11.05 ? Math.exp(-(T - 11.05) / 0.15) : 0,
  );
  if (T < 4.4) {
    const counted = Math.min(6, Math.floor(Math.max(0, T - 2.4) / 0.55) + 1);
    const flick = T > 2.6 ? Math.max(0, Math.sin(((T - 2.9) / 0.55) * Math.PI * 2)) : 0;
    return (
      <Cam
        T={T}
        keys={[
          { t: 0, x: 560, y: 980, z: 1.02 },
          { t: 2.3, x: 660, y: 980, z: 1.3 },
          { t: 4.4, x: 690, y: 940, z: 1.55 },
        ]}
      >
        <NightRoom t={T} lightning={lightning}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={700}
            y={1372}
            sit
            mood={T < 2.3 ? 'happy' : 'grin'}
            lookY={0.6}
            lookX={-0.2}
            armL={{ s: 14, e: 106 }}
            armR={{ s: 22 + flick * 18, e: 84 + flick * 30 }}
            holdL={
              <g transform="rotate(-80)">
                <Notes count={Math.max(1, counted)} spread={0.6} />
              </g>
            }
            holdR={
              <g transform="rotate(30)">
                <Notes count={1} />
              </g>
            }
          />
        </NightRoom>
      </Cam>
    );
  }
  if (T < 6.1) {
    const lift = ramp(T, 4.55, 4.85) * (1 - ramp(T, 5.35, 5.6));
    const stuff = ramp(T, 4.85, 5.2);
    const wink = T > 5.62;
    return (
      <Cam
        T={T}
        keys={[
          { t: 4.4, x: 640, y: 1040, z: 1.28 },
          { t: 5.55, x: 620, y: 1020, z: 1.32 },
          { t: 5.75, x: 480, y: 900, z: 1.95 },
        ]}
      >
        <NightRoom t={T} lift={lift} money={stuff > 0.5 ? 1 : 0}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={470}
            y={1520}
            mood={wink ? 'wink' : 'grin'}
            lookX={wink ? -0.2 : 0.8}
            turn={wink ? -0.4 : 0.5}
            armR={
              wink
                ? { s: 40, e: 120 }
                : limb(T, [
                    [4.4, 20, 90],
                    [4.55, 80, 20],
                    [4.85, 90, 0],
                    [5.2, 70, 10],
                    [5.4, 30, 30],
                  ])
            }
            armL={limb(T, [
              [4.4, 14, 100],
              [4.6, 60, 40],
              [5.4, 60, 40],
              [5.6, 10, 10],
            ])}
            holdR={!wink && stuff < 0.5 ? <Notes count={4} spread={0.7} /> : undefined}
          />
        </NightRoom>
      </Cam>
    );
  }
  if (T < 6.85) {
    const x = kf(T, [
      [6.1, 470],
      [6.72, 150],
    ]);
    const door = ramp(T, 6.15, 6.35) * (1 - ramp(T, 6.68, 6.8));
    return (
      <Cam
        T={T}
        keys={[
          { t: 6.1, x: 520, y: 1040, z: 1.08 },
          { t: 6.85, x: 440, y: 1040, z: 1.12 },
        ]}
      >
        <NightRoom t={T} doorOpen={door}>
          {T < 6.72 && (
            <Actor who="abebe" look={ABEBE} T={T} x={x} y={1440} flip walk={T * 11} mood="happy" />
          )}
        </NightRoom>
      </Cam>
    );
  }
  if (T < 10.3) {
    // The brother tiptoes in, lifts the mattress, takes it, brags, runs.
    const door = ramp(T, 6.85, 7.1) * (1 - ramp(T, 10.0, 10.2));
    const x = kf(T, [
      [6.9, 180],
      [7.85, 520],
      [9.55, 520],
      [10.05, 120],
    ]);
    const walking = (T > 6.9 && T < 7.85) || T > 9.55;
    const lift = ramp(T, 7.85, 8.05) * (1 - ramp(T, 8.35, 8.5));
    const has = T > 8.2;
    const brag = T > 8.5 && T < 9.55;
    const kiss = T > 9.05 && T < 9.5;
    return (
      <Cam
        T={T}
        keys={[
          { t: 6.85, x: 300, y: 1000, z: 1.35 },
          { t: 7.85, x: 540, y: 1010, z: 1.3 },
          { t: 8.5, x: 540, y: 960, z: 1.55 },
          { t: 9.4, x: 520, y: 900, z: 1.85 },
          { t: 9.6, x: 480, y: 1000, z: 1.3 },
          { t: 10.2, x: 300, y: 1020, z: 1.2 },
        ]}
      >
        <NightRoom t={T} doorOpen={door} lift={lift} money={T < 8.2 ? 1 : 0}>
          {T < 10.05 && (
            <Actor
              who="brother"
              look={BROTHER}
              T={T}
              x={x}
              y={1500}
              flip={T > 9.55}
              walk={walking ? T * (T > 9.55 ? 15 : 7) : undefined}
              mood={brag ? (kiss ? 'love' : 'smug') : 'sneaky'}
              lookX={brag ? -0.3 : 0.6}
              turn={brag ? -0.3 : 0.4}
              armL={T < 7.85 ? { s: 50, e: 110 } : brag ? { s: 20, e: 60 } : { s: 20, e: 20 }}
              armR={
                T < 7.85
                  ? { s: 60, e: 120 }
                  : brag
                    ? kiss
                      ? { s: 30, e: 150 }
                      : { s: 85 + Math.sin(T * 9) * 8, e: 70 }
                    : limb(T, [
                        [7.85, 70, 20],
                        [8.2, 85, 0],
                        [8.4, 40, 60],
                      ])
              }
              holdR={has ? <Notes count={4} spread={1} /> : undefined}
            />
          )}
        </NightRoom>
      </Cam>
    );
  }
  // Abebe comes back to an empty bed.
  const lift = ramp(T, 10.6, 10.85);
  const shock = T > 10.9;
  return (
    <Cam
      T={T}
      shake={T > 11.05 && T < 11.6 ? 0.6 : 0}
      keys={[
        { t: 10.3, x: 600, y: 1040, z: 1.25 },
        { t: 10.9, x: 580, y: 1020, z: 1.3 },
        { t: 12.2, x: 480, y: 880, z: 2.3 },
      ]}
    >
      <NightRoom t={T} lift={lift} lightning={lightning}>
        <Actor
          who="abebe"
          look={ABEBE}
          T={T}
          x={470}
          y={1520}
          mood={shock ? (T > 11.3 ? 'shock' : 'shock') : 'neutral'}
          turn={shock ? -0.3 : 0.5}
          lookX={shock ? -0.4 : 0.8}
          lookY={shock ? -0.2 : 0.4}
          armR={
            shock
              ? limb(T, [
                  [10.9, 80, 10],
                  [11.3, 120, 40],
                ])
              : limb(T, [
                  [10.3, 10, 10],
                  [10.6, 80, 10],
                ])
          }
          armL={
            shock
              ? limb(T, [
                  [10.9, 20, 20],
                  [11.3, 120, 40],
                ])
              : { s: 10, e: 10 }
          }
          squash={shock ? Math.exp(-(T - 10.9) / 0.15) * -0.6 : 0}
        />
      </NightRoom>
    </Cam>
  );
}

// ------------------------------------------------------------------ BEFORE: the meeting

function Meeting({ T }: { T: number }) {
  const people = (stage: 'sit' | 'argue' | 'leave') => {
    const zx =
      stage === 'leave'
        ? kf(T, [
            [20.0, 300],
            [20.95, -150],
          ])
        : 300;
    const zStand = stage === 'leave';
    const leaving = T > 20.05;
    return (
      <g>
        <Chair x={300} y={1420} />
        <Chair x={640} y={1390} color="#D9D6CF" />
        <Cube x={360} y={1270} w={200} h={150} d={90} color="#7A5A3E" r={6} />
        {zStand ? (
          <Actor
            who="collector"
            look={COLLECTOR}
            T={T}
            x={zx}
            y={1450}
            flip={leaving}
            walk={leaving ? T * 13 : undefined}
            mood={leaving ? 'sneaky' : 'nervous'}
            lookX={-0.2}
            armL={
              leaving
                ? { s: 10, e: 30 }
                : limb(T, [
                    [18.6, 20, 20],
                    [18.9, 80, 90],
                    [19.9, 80, 90],
                  ])
            }
            armR={
              leaving
                ? { s: 40, e: 60 }
                : limb(T, [
                    [18.6, 20, 20],
                    [18.9, 80, 90],
                    [19.8, 80, 90],
                    [20.0, 40, 60],
                  ])
            }
            holdR={T > 19.85 ? <Umbrella open={ramp(T, 19.9, 20.05)} color="#7A3C9E" /> : undefined}
          />
        ) : (
          <Actor
            who="collector"
            look={COLLECTOR}
            T={T}
            x={300}
            y={1450}
            sit
            mood={T > 13.3 ? 'shock' : 'neutral'}
            lookY={0.7}
            lookX={0.3}
            armL={{ s: 20 + Math.sin(T * 17) * 10, e: 70 + Math.sin(T * 13) * 20 }}
            armR={{ s: 30 + Math.cos(T * 15) * 12, e: 60 + Math.cos(T * 11) * 25 }}
          />
        )}
        {!zStand && <Handbag x={380} y={1300} />}
        <Actor
          who="member1"
          look={ELDER}
          T={T}
          x={stage === 'sit' ? 650 : 720}
          y={1420}
          sit={T < 15.32}
          flip
          mood={T > 15.3 ? 'angry' : 'neutral'}
          lookX={stage === 'leave' ? 1 : -0.5}
          armR={T > 15.3 && T < 16.4 ? { s: 30, e: 150 } : { s: 15, e: 20 }}
          armL={T > 16.4 && T < 18.6 ? { s: 70, e: 10 } : { s: 12, e: 20 }}
        />
        <Actor
          who="member2"
          look={TIGIST}
          T={T}
          x={stage === 'sit' ? 880 : 930}
          y={1470}
          flip
          mood={T > 16.05 ? 'angry' : 'worried'}
          lookX={-0.8}
          armR={T > 16.05 && T < 17.6 ? { s: 95, e: 0 } : { s: 30, e: 110 }}
          armL={{ s: 30, e: 110 }}
        />
      </g>
    );
  };
  const rain = <RainLayer f={T * 30} amount={1.2} slow={T < 13.25 ? 0.18 : 1} />;

  if (T < 13.25) {
    // Slow motion: the notebook slips from her bag into the puddle.
    const y = kf(T, [
      [12.2, 1180],
      [12.85, 1618],
    ]);
    const rot = (T - 12.2) * 90;
    const splash = (T - 12.85) / 0.9;
    return (
      <Cam
        T={T}
        keys={[
          { t: 12.2, x: 300, y: 1480, z: 2.0 },
          { t: 13.25, x: 260, y: 1540, z: 2.35 },
        ]}
      >
        <Courtyard t={(T - 12.2) * 0.25 + 12.2}>
          {people('sit')}
          <g transform={`translate(${240 + (T - 12.2) * 30} ${y}) rotate(${rot})`}>
            {T < 12.88 && <Notebook />}
          </g>
          {T >= 12.85 && (
            <g transform="translate(240 1640) scale(1 0.35)">
              <g transform="rotate(8)">
                <Notebook wet={1} />
              </g>
            </g>
          )}
          <Splash x={240} y={1640} p={splash} />
        </Courtyard>
        {rain}
      </Cam>
    );
  }
  if (T < 15.3) {
    return (
      <Cam
        T={T}
        shake={0.15}
        keys={[
          { t: 13.25, x: 340, y: 1060, z: 1.75 },
          { t: 15.3, x: 330, y: 1020, z: 1.95 },
        ]}
      >
        <Courtyard t={T}>
          {people('sit')}
          {/* Papers flying out of the bag. */}
          {Array.from({ length: 6 }, (_, i) => {
            const p = ((T - 13.4 - i * 0.25) % 1.5) / 1.5;
            if (T < 13.4 + i * 0.25 || p < 0) return null;
            return (
              <rect
                key={i}
                x={380 + p * (i % 2 ? 260 : -260)}
                y={1180 - p * 300 + p * p * 420}
                width={50}
                height={64}
                fill="#F4F1E8"
                transform={`rotate(${p * 400 + i * 50} ${400} ${1180})`}
              />
            );
          })}
        </Courtyard>
        {rain}
      </Cam>
    );
  }
  if (T < 18.6) {
    return (
      <Cam
        T={T}
        shake={0.25}
        keys={[
          { t: 15.3, x: 720, y: 960, z: 1.7 },
          { t: 16.05, x: 720, y: 950, z: 1.8 },
          { t: 16.15, x: 900, y: 990, z: 1.7 },
          { t: 17.3, x: 900, y: 980, z: 1.85 },
          { t: 17.4, x: 460, y: 1060, z: 1.55 },
          { t: 18.6, x: 460, y: 1030, z: 1.7 },
        ]}
      >
        <Courtyard t={T}>
          {people('argue')}
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={440}
            y={1640}
            scale={1.08}
            mood={T > 17.3 ? 'angry' : 'worried'}
            lookX={T > 17.3 ? -0.1 : T > 16.1 ? 0.8 : 0.4}
            armR={T > 17.3 ? { s: 150, e: 10 } : { s: 10, e: 20 }}
            armL={T > 17.3 ? { s: 40, e: 90 } : { s: 10, e: 20 }}
          />
        </Courtyard>
        {rain}
      </Cam>
    );
  }
  return (
    <Cam
      T={T}
      keys={[
        { t: 18.6, x: 380, y: 1040, z: 1.55 },
        { t: 20.0, x: 380, y: 1040, z: 1.4 },
        { t: 20.95, x: 260, y: 1060, z: 1.2 },
      ]}
    >
      <Courtyard t={T}>
        {people('leave')}
        <Actor
          who="abebe"
          look={ABEBE}
          T={T}
          x={560}
          y={1640}
          scale={1.08}
          mood={T > 20.1 ? 'shock' : 'worried'}
          lookX={-0.8}
          turn={-0.4}
        />
      </Courtyard>
      {rain}
    </Cam>
  );
}

// ------------------------------------------------------------------ BEFORE: the call

const EAR: Limb = { s: 100, e: -128 };
const LOOK_AT_PHONE: Limb = { s: 22, e: 104 };

function Call({ T }: { T: number }) {
  if (T >= 22.9 && T < 23.75) {
    const off = T > 23.4;
    return (
      <Cam
        T={T}
        keys={[
          { t: 22.9, x: 480, y: 980, z: 1.55 },
          { t: 23.75, x: 490, y: 960, z: 1.75 },
        ]}
      >
        <SittingRoom>
          <Actor
            who="collector"
            look={COLLECTOR}
            T={T}
            x={480}
            y={1330}
            sit
            mood={off ? 'smug' : 'sneaky'}
            lookY={0.6}
            lookX={0.4}
            armR={{ s: 20, e: 100 }}
            armL={off ? { s: 20, e: 100 } : { s: 10, e: 20 }}
            holdR={
              <g transform={`rotate(${off ? 0 : Math.sin(T * 60) * 4})`}>
                <PhoneFace x={0} y={-40} scale={0.34} dark={off}>
                  {!off && <IncomingCall name="አበበ" t={T} />}
                </PhoneFace>
              </g>
            }
          />
        </SittingRoom>
      </Cam>
    );
  }
  return <CallStreet T={T} />;
}

function CallStreet({ T, frozen = false }: { T: number; frozen?: boolean }) {
  const late = T >= 23.75;
  const arm = late
    ? EAR
    : limb(T, [
        [20.95, LOOK_AT_PHONE.s, LOOK_AT_PHONE.e],
        [21.25, LOOK_AT_PHONE.s, LOOK_AT_PHONE.e],
        [21.5, EAR.s, EAR.e],
      ]);
  const mood = late ? (T > 24.9 ? 'cry' : 'sad') : T > 21.5 ? 'worried' : 'neutral';
  const keys: CamKey[] = late
    ? [
        { t: 23.75, x: 470, y: 1010, z: 1.9 },
        { t: 25.9, x: 470, y: 995, z: 2.4 },
      ]
    : [
        { t: 20.95, x: 460, y: 1000, z: 1.45 },
        { t: 22.9, x: 450, y: 900, z: 1.75 },
      ];
  return (
    <>
      <Cam T={T} keys={keys}>
        <NightStreet t={T}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={430}
            y={1620}
            scale={1.15}
            mood={mood}
            tears={late ? ramp(T, 24.6, 25.6) : 0}
            lookX={late ? -0.2 : 0.3}
            lookY={late ? 0.3 : T < 21.3 ? 0.8 : 0}
            tilt={late ? -4 : 0}
            armR={arm}
            armL={{ s: 8, e: 12 }}
            holdR={
              <g transform={T < 21.4 ? 'rotate(0)' : 'rotate(-20)'}>
                <PhoneSmall on={!late} />
              </g>
            }
          />
          {/* Rain runs off his cap. */}
          {Array.from({ length: 5 }, (_, i) => (
            <path
              key={i}
              d={`M${330 + i * 50} ${((T * 600 + i * 70) % 220) + 900}v26`}
              stroke="#C9D6E6"
              strokeWidth="5"
              opacity="0.7"
            />
          ))}
        </NightStreet>
        <RainLayer f={T * 30} amount={1.3} slow={frozen ? 0 : 1} />
      </Cam>
      {late && !frozen && T > 24.3 && (
        <g
          transform={`translate(230 ${500 - 30 * (1 - ramp(T, 24.3, 24.6))}) rotate(-6)`}
          opacity={ramp(T, 24.3, 24.5)}
        >
          <PhoneFace x={0} y={0} scale={0.6}>
            <Calling off t={T} />
          </PhoneFace>
        </g>
      )}
    </>
  );
}

/** "ሁስ!": the last frame of the call, frozen, punched in, shaking. */
function Freeze({ T }: { T: number }) {
  const since = T - SC.huss[0];
  const k = Math.exp(-since / 0.25);
  const zoom = 1.12 + 0.1 * k;
  const sx = Math.sin(since * 70) * 26 * k;
  const sy = Math.cos(since * 90) * 20 * k;
  return (
    <g
      transform={`translate(${540 + sx} ${1130 + sy}) scale(${zoom}) rotate(${-2 * (1 - k)}) translate(-540 -960)`}
    >
      <CallStreet T={25.88} frozen />
    </g>
  );
}

// ------------------------------------------------------------------ the turn: the phone lights up

function Glow({ T }: { T: number }) {
  const lit = ramp(T, 27.75, 27.95);
  const dive = ramp(T, 28.95, 29.6, Easing.in(Easing.cubic));
  const z = 1 + dive * 7;
  return (
    <g>
      <rect width="1080" height="1920" fill="#06080C" />
      <g transform={`translate(540 960) scale(${z}) translate(-540 -960)`}>
        <defs>
          <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#FFD86A" stopOpacity="0.9" />
            <stop offset="0.5" stopColor="#FFC72C" stopOpacity="0.25" />
            <stop offset="1" stopColor="#FFC72C" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="540" cy="960" r={520 + Math.sin(T * 8) * 20} fill="url(#glow)" opacity={lit} />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d={`M540 960L${540 + Math.cos((i / 12) * Math.PI * 2 + T * 0.6) * 1400} ${960 + Math.sin((i / 12) * Math.PI * 2 + T * 0.6) * 1400}L${540 + Math.cos(((i + 0.35) / 12) * Math.PI * 2 + T * 0.6) * 1400} ${960 + Math.sin(((i + 0.35) / 12) * Math.PI * 2 + T * 0.6) * 1400}Z`}
            fill="#FFE29A"
            opacity={lit * 0.12}
          />
        ))}
        <g transform={`translate(0 ${Math.sin(T * 40) * (T < 28.4 ? 3 : 0)})`}>
          <PhoneFace x={540} y={960} scale={1.35} rotate={-4 * (1 - dive)}>
            {lit > 0 ? <Notification t={T - 27.8} /> : <rect width="300" height="600" fill="#050607" />}
          </PhoneFace>
        </g>
        {/* Rain drops on the glass, in the glow. */}
        {Array.from({ length: 18 }, (_, i) => (
          <circle
            key={i}
            cx={360 + ((i * 97) % 360)}
            cy={560 + ((i * 211) % 800)}
            r={6 + (i % 4) * 3}
            fill="#FFFFFF"
            opacity={0.25 * (1 - dive)}
          />
        ))}
      </g>
      {/* Into the screen: gold fills everything. */}
      <rect width="1080" height="1920" fill="#FFC72C" opacity={ramp(T, 29.25, 29.6)} />
    </g>
  );
}

// ------------------------------------------------------------------ AFTER: Selam

function Selam({ T }: { T: number }) {
  if (T >= 34.2) return <PhoneShow T={T} />;
  const sx = kf(T, [
    [29.6, 1200],
    [30.5, 730],
  ]);
  const walking = T < 30.5;
  return (
    <Cam
      T={T}
      keys={[
        { t: 29.6, x: 540, y: 1080, z: 1.22 },
        { t: 32.5, x: 540, y: 1060, z: 1.28 },
        { t: 32.62, x: 400, y: 960, z: 1.8 },
        { t: 33.4, x: 400, y: 960, z: 1.85 },
        { t: 33.5, x: 580, y: 1020, z: 1.38 },
        { t: 34.2, x: 620, y: 990, z: 1.5 },
      ]}
    >
      <CafeStreet t={T}>
        <CafeTable x={110} y={1640} />
        <Actor
          who="abebe"
          look={ABEBE}
          T={T}
          x={340}
          y={1620}
          sit
          mood={T > 32.6 ? 'worried' : T > 30.4 ? 'neutral' : 'sad'}
          tilt={T > 32.6 && T < 33.5 ? 8 : 0}
          lookX={T > 30.2 ? 0.8 : 0}
          lookY={T < 30.2 ? 0.6 : -0.2}
          turn={T > 30.2 ? 0.4 : 0}
          armL={{ s: 20, e: 90 }}
          armR={T > 32.62 && T < 33.4 ? { s: 70, e: 60 } : { s: 18, e: 70 }}
        />
        <Actor
          who="selam"
          look={SELAM}
          T={T}
          x={sx}
          y={1660}
          flip
          walk={walking ? T * 10 : undefined}
          mood={T > 33.4 ? 'grin' : T > 31.5 ? 'happy' : 'neutral'}
          lookX={0.6}
          turn={0.3}
          armR={
            T > 33.45
              ? { s: 75, e: 10 }
              : walking
                ? { s: 10, e: 20 }
                : limb(T, [
                    [30.5, 10, 20],
                    [30.8, 60, 120],
                    [32.4, 60, 120],
                    [32.6, 20, 100],
                  ])
          }
          armL={walking ? { s: 10, e: 20 } : { s: 40, e: 130 }}
          holdR={
            T > 32.5 ? (
              <g transform="rotate(-90)">
                <PhoneSmall />
              </g>
            ) : undefined
          }
        />
      </CafeStreet>
    </Cam>
  );
}

/** Selam's phone, close: the app, and why it beats the notebook. */
function PhoneShow({ T }: { T: number }) {
  const chips: Array<[number, string, ReactNode]> = [
    [34.75, 'ደብተር አይጠፋም', <Notebook key="n" />],
    [35.55, 'ስልክ አይዘጋም', <PhoneSmall key="p" />],
  ];
  return (
    <g>
      <g filter="url(#soft)">
        <g transform="translate(-200 -300) scale(1.4)">
          <CafeStreet t={T} />
        </g>
      </g>
      <Cam
        T={T}
        keys={[
          { t: 34.2, x: 540, y: 960, z: 1.0 },
          { t: 36.6, x: 540, y: 940, z: 1.08 },
        ]}
      >
        <PhoneFace x={540} y={820} scale={1.5} rotate={-3}>
          <AppHome joined={0} f={T * 30} />
        </PhoneFace>
        <Hand x={700} y={1300} skin={SELAM.skin} sleeve={SELAM.top} />
        {chips.map(([at, text, icon], i) => {
          const s = spring({ frame: (T - at) * 30, fps: 30, config: { damping: 12, stiffness: 200 } });
          if (T < at) return null;
          return (
            <g
              key={text}
              transform={`translate(${i ? 500 : 470} ${i ? 1160 : 1000}) scale(${s}) rotate(${i ? 3 : -3})`}
            >
              <rect x={-290} y={-70} width={580} height={140} rx={70} fill="#FFFFFF" />
              <g transform="translate(-215 0) scale(0.55)">{icon}</g>
              <text x={-150} y={16} fontFamily={AM} fontWeight="700" fontSize="44" fill="#16181D">
                {text}
              </text>
              <circle cx={235} cy={0} r={34} fill="#169A57" />
              <path d="M219 0l12 12 22-24" stroke="#FFF" strokeWidth="8" fill="none" strokeLinecap="round" />
            </g>
          );
        })}
      </Cam>
    </g>
  );
}

/** A big blocky hand holding a phone from below, with a thumb that can reach (tx, ty). */
function Hand({
  x,
  y,
  skin,
  sleeve,
  tx,
  ty,
}: {
  x: number;
  y: number;
  skin: string;
  sleeve: string;
  tx?: number;
  ty?: number;
}) {
  const thumbX = tx ?? x - 90;
  const thumbY = ty ?? y - 120;
  return (
    <g>
      <Cube x={x - 160} y={y - 60} w={300} h={260} d={80} color={skin} r={40} />
      <Cube x={x - 200} y={y + 160} w={330} h={600} d={90} color={sleeve} r={30} />
      <g>
        <path
          d={`M${x - 120} ${y - 20}L${thumbX} ${thumbY}`}
          stroke={shade(skin, -0.08)}
          strokeWidth="78"
          strokeLinecap="round"
        />
        <path
          d={`M${x - 120} ${y - 20}L${thumbX} ${thumbY}`}
          stroke={shade(skin, 0.1)}
          strokeWidth="50"
          strokeLinecap="round"
          opacity="0.5"
        />
        <circle cx={thumbX} cy={thumbY} r={24} fill={shade(skin, 0.3)} opacity="0.5" />
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ AFTER: join and pay

function JoinPay({ T }: { T: number }) {
  if (T >= 38.9) {
    return (
      <Cam
        T={T}
        keys={[
          { t: 38.9, x: 540, y: 980, z: 1.5 },
          { t: 40, x: 540, y: 940, z: 1.62 },
        ]}
      >
        <CafeStreet t={T}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={540}
            y={1720}
            scale={1.1}
            mood="grin"
            armR={{ s: 150, e: 20 }}
            armL={{ s: 40, e: 120 }}
            holdR={
              <g transform="rotate(-10)">
                <PhoneSmall />
              </g>
            }
            squash={Math.exp(-(T - 38.9) / 0.12) * 0.4}
          />
        </CafeStreet>
      </Cam>
    );
  }
  const pay = T >= 37.45;
  const slide = ramp(T, 37.3, 37.55);
  const joined = T >= 36.98 ? 1 : 0;
  const paid = T >= 38.33 ? 1 : 0;
  // The thumb: to Join (screen 150, 405) then to Pay (150, 345); phone at (540, 900) × 1.85.
  const toScreen = (sx: number, sy: number): [number, number] => [
    540 + (sx - 150) * 1.85,
    900 + (sy - 300) * 1.85,
  ];
  const [jx, jy] = toScreen(150, 405);
  const [px, py] = toScreen(150, 345);
  const rest: [number, number] = [740, 1340];
  const press = (at: number) => Math.exp(-Math.abs(T - at) / 0.06);
  const tx = kf(T, [
    [36.6, rest[0]],
    [36.88, jx],
    [37.1, jx],
    [37.4, rest[0]],
    [38.15, px + 10],
    [38.45, px],
    [38.7, rest[0]],
  ]);
  const ty = kf(T, [
    [36.6, rest[1]],
    [36.88, jy + 20],
    [37.1, jy + 20],
    [37.4, rest[1]],
    [38.15, py + 30],
    [38.45, py + 20],
    [38.7, rest[1]],
  ]);
  const coin = ramp(T, 38.4, 38.85);
  return (
    <g>
      <g filter="url(#soft)">
        <g transform="translate(-300 -400) scale(1.5)">
          <CafeStreet t={T} />
        </g>
      </g>
      <Cam
        T={T}
        keys={[
          { t: 36.6, x: 540, y: 940, z: 1.0 },
          { t: 38.9, x: 540, y: 900, z: 1.1 },
        ]}
      >
        <PhoneFace x={540} y={900} scale={1.85} rotate={2}>
          <g transform={`translate(${-slide * 300} 0)`}>
            <AppHome joined={joined} f={T * 30} />
          </g>
          <g transform={`translate(${(1 - slide) * 300} 0)`}>{pay && <PayScreen paid={paid} f={T * 30} />}</g>
          {/* Tap ripples. */}
          {[36.95, 38.3].map((at) =>
            T > at && T < at + 0.4 ? (
              <circle
                key={at}
                cx={150}
                cy={at < 38 ? 405 : 345}
                r={10 + (T - at) * 300}
                fill="none"
                stroke="#16181D"
                strokeWidth="4"
                opacity={1 - (T - at) / 0.4}
              />
            ) : null,
          )}
        </PhoneFace>
        <Hand
          x={760}
          y={1450}
          skin={ABEBE.skin}
          sleeve={ABEBE.top}
          tx={tx}
          ty={ty + (press(36.95) + press(38.3)) * 10}
        />
        {coin > 0 && coin < 1 && (
          <g
            transform={`translate(${540 + coin * 200} ${640 - Math.sin(coin * Math.PI) * 260}) scale(${1.4 - coin * 0.6})`}
          >
            <circle r={60} fill="#B07A00" />
            <circle r={52} fill="url(#gold)" />
          </g>
        )}
        {T > 38.45 && (
          <g
            transform={`translate(540 ${330 - ramp(T, 38.45, 38.9) * 40}) scale(${spring({ frame: (T - 38.45) * 30, fps: 30, config: { damping: 12 } })})`}
          >
            <rect x={-270} y={-70} width={540} height={140} rx={70} fill="#169A57" />
            <text x={0} y={22} textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="62" fill="#FFF">
              +1,000 ብር ✓
            </text>
          </g>
        )}
      </Cam>
    </g>
  );
}

// ------------------------------------------------------------------ AFTER: five stars

function Stars({ T }: { T: number }) {
  const filled = T < 40.45 ? 0 : Math.min(5, (T - 40.45) / 0.4 + 1);
  return (
    <Cam
      T={T}
      keys={[
        { t: 40, x: 540, y: 1040, z: 1.0 },
        { t: 42.1, x: 540, y: 1000, z: 1.08 },
        { t: 44.25, x: 540, y: 980, z: 1.16 },
      ]}
    >
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF8A3D" />
          <stop offset="0.55" stopColor="#FFC56E" />
          <stop offset="1" stopColor="#FFE6B8" />
        </linearGradient>
      </defs>
      <rect x="-200" y="-200" width="1480" height="2320" fill="url(#hero-sky)" />
      <circle cx="540" cy="1150" r="300" fill="#FFF1C9" opacity="0.8" />
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          d={`M540 1150L${540 + Math.cos((i / 16) * Math.PI * 2 + T * 0.2) * 1600} ${1150 + Math.sin((i / 16) * Math.PI * 2 + T * 0.2) * 1600}L${540 + Math.cos(((i + 0.4) / 16) * Math.PI * 2 + T * 0.2) * 1600} ${1150 + Math.sin(((i + 0.4) / 16) * Math.PI * 2 + T * 0.2) * 1600}Z`}
          fill="#FFFFFF"
          opacity="0.12"
        />
      ))}
      {/* Addis skyline in silhouette. */}
      {[
        [-40, 1260, 160],
        [110, 1180, 120],
        [220, 1300, 140],
        [700, 1220, 130],
        [820, 1140, 110],
        [920, 1280, 180],
      ].map(([x, y, w], i) => (
        <rect key={i} x={x} y={y} width={w} height={800} fill="#B0562A" opacity="0.55" />
      ))}
      <rect x="-200" y="1500" width="1480" height="700" fill="#C9743A" opacity="0.6" />
      <g
        transform={`translate(540 ${640 + Math.sin(T * 2) * 10}) scale(${0.8 + 0.2 * spring({ frame: (T - 40) * 30, fps: 30, config: { damping: 12 } })})`}
      >
        <TrustCard filled={filled} f={T * 30} />
      </g>
      <Actor
        who="abebe"
        look={ABEBE}
        T={T}
        x={540}
        y={1900}
        scale={1.25}
        mood={T > 42.1 ? 'proud' : 'happy'}
        lookY={-0.9}
        armL={T > 42.1 ? { s: 160, e: 10 } : { s: 20, e: 30 }}
        armR={T > 42.1 ? { s: 40, e: 120 } : { s: 20, e: 30 }}
      />
    </Cam>
  );
}

// ------------------------------------------------------------------ AFTER: the live draw

const GROUP: Array<{ who: Who; look: Look; x: number; y: number; flip?: boolean }> = [
  { who: 'selam', look: SELAM, x: 200, y: 1560 },
  { who: 'member1', look: ELDER, x: 420, y: 1500 },
  { who: 'abebe', look: ABEBE, x: 640, y: 1600, flip: true },
  { who: 'member2', look: TIGIST, x: 870, y: 1540, flip: true },
];

function Draw({ T }: { T: number }) {
  // The reel: fast, then slowing onto "አበበ" (index 5) at 48.0.
  const landAt = 48.0;
  const spin = T < 46.3 ? 0 : Math.min(1, (T - 46.3) / (landAt - 46.3));
  const pos = 5 + 24 * (1 - (1 - spin) ** 3) - 24;
  const done = T >= landAt;
  const won = T >= 48.95;
  if (T >= 46.3 && T < 47.3) return <DrawPhone T={T} pos={pos} done={false} />;
  if (T >= 47.3 && T < 48.0) {
    // Abebe, close, sweating.
    return (
      <Cam
        T={T}
        shake={0.12}
        keys={[
          { t: 47.3, x: 640, y: 940, z: 2.3 },
          { t: 48, x: 640, y: 930, z: 2.6 },
        ]}
      >
        <Yard t={T}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={640}
            y={1600}
            flip
            mood="nervous"
            lookY={0.6}
            armR={LOOK_AT_PHONE}
            armL={{ s: 30, e: 120 }}
            holdR={<PhoneSmall />}
          />
        </Yard>
      </Cam>
    );
  }
  if (T >= 48.0 && T < 48.4) return <DrawPhone T={T} pos={5} done />;
  if (T >= 48.4 && T < 48.95) {
    // Slow motion: it sinks in.
    const s = (T - 48.4) / 0.55;
    return (
      <Cam
        T={T}
        keys={[
          { t: 48.4, x: 640, y: 960, z: 2.2 },
          { t: 48.95, x: 640, y: 940, z: 2.7 },
        ]}
      >
        <Yard t={48.4 + s * 0.15}>
          <Actor
            who="abebe"
            look={ABEBE}
            T={T}
            x={640}
            y={1600}
            flip
            mood="shock"
            lookX={-0.3}
            armR={limb(T, [
              [48.4, LOOK_AT_PHONE.s, LOOK_AT_PHONE.e],
              [48.95, 60, 80],
            ])}
            armL={limb(T, [
              [48.4, 30, 120],
              [48.95, 70, 140],
            ])}
            holdR={<PhoneSmall />}
          />
        </Yard>
      </Cam>
    );
  }
  const jump = won ? Math.max(0, Math.sin(((T - 48.95) / 0.7) * Math.PI)) * 220 : 0;
  return (
    <Cam
      T={T}
      shake={won ? 0.15 : 0}
      keys={
        won
          ? [
              { t: 48.95, x: 560, y: 1000, z: 1.15 },
              { t: 50.8, x: 560, y: 980, z: 1.25 },
            ]
          : [
              { t: 44.25, x: 540, y: 1100, z: 1.05 },
              { t: 46.3, x: 540, y: 1060, z: 1.22 },
            ]
      }
    >
      <Yard t={T}>
        {GROUP.map((p) => {
          const me = p.who === 'abebe';
          const cheering = won && !me;
          return (
            <Actor
              key={p.who}
              who={p.who}
              look={p.look}
              T={T}
              x={p.x}
              y={p.y - (me ? jump : 0)}
              flip={p.flip}
              scale={0.95}
              mood={won ? (me ? 'grin' : 'happy') : p.who === 'member1' ? 'worried' : 'neutral'}
              lookY={won ? -0.2 : 0.7}
              lookX={won && !me ? (p.x < 640 ? 0.8 : -0.8) : 0}
              armR={
                cheering
                  ? { s: 150 + Math.sin(T * 12 + p.x) * 12, e: 20 }
                  : me && won
                    ? { s: 160, e: 10 }
                    : LOOK_AT_PHONE
              }
              armL={
                cheering || (me && won) ? { s: 150 + Math.cos(T * 11 + p.x) * 12, e: 20 } : { s: 25, e: 110 }
              }
              holdR={me && won ? undefined : <PhoneSmall />}
              squash={me && won ? Math.max(0, -Math.sin(((T - 48.95) / 0.7) * Math.PI)) * 0.5 : 0}
            />
          );
        })}
        {!won && (
          <g transform="translate(540 760)">
            <rect x={-170} y={-50} width={340} height={100} rx={50} fill="#E0344B" />
            <circle cx={-110} cy={0} r={16} fill="#FFF" opacity={0.5 + 0.5 * Math.sin(T * 8)} />
            <text
              x={20}
              y={18}
              textAnchor="middle"
              fontFamily={AM}
              fontWeight="700"
              fontSize="50"
              fill="#FFF"
            >
              ቀጥታ እጣ
            </text>
          </g>
        )}
        {won && (
          <g
            transform={`translate(540 640) scale(${spring({ frame: (T - 48.95) * 30, fps: 30, config: { damping: 10 } })}) rotate(-4)`}
          >
            <text
              x={0}
              y={0}
              textAnchor="middle"
              fontFamily={WIDE}
              fontWeight="800"
              fontSize="118"
              fill="#FFC72C"
              stroke="#16181D"
              strokeWidth="12"
              paintOrder="stroke"
            >
              6,000 ብር
            </text>
          </g>
        )}
      </Yard>
      {won && (
        <>
          <CoinRain f={(T - 48.4) * 30} count={30} />
          <Confetti f={(T - 48.95) * 30} />
        </>
      )}
    </Cam>
  );
}

function DrawPhone({ T, pos, done }: { T: number; pos: number; done: boolean }) {
  return (
    <g>
      <g filter="url(#soft)">
        <g transform="translate(-300 -500) scale(1.6)">
          <Yard t={T} />
        </g>
      </g>
      <Cam
        T={T}
        shake={done ? 0.3 : 0}
        keys={[
          { t: 46.3, x: 540, y: 960, z: 1.0 },
          { t: 48.4, x: 540, y: 940, z: 1.12 },
        ]}
      >
        <PhoneFace x={540} y={800} scale={1.85} rotate={-2}>
          <DrawScreen pos={pos} done={done} f={T * 30} />
        </PhoneFace>
        {done && (
          <g opacity={1 - ramp(T, 48.2, 48.4)}>
            <circle
              cx={540}
              cy={800}
              r={200 + (T - 48) * 2000}
              fill="none"
              stroke="#FFC72C"
              strokeWidth="30"
            />
          </g>
        )}
      </Cam>
    </g>
  );
}

// ------------------------------------------------------------------ AFTER: the shop

function ShopScene({ T }: { T: number }) {
  const open = ramp(T, 50.85, 51.5);
  const momX = kf(T, [
    [51.8, -260],
    [52.45, 300],
  ]);
  const momWalk = T > 51.8 && T < 52.45;
  const bro = T >= 53.85;
  const broY = bro
    ? kf(T, [
        [53.85, 2400],
        [54.1, 1650],
      ])
    : 2400;
  const end = T >= 56.1;
  const keys: CamKey[] =
    T < 51.8
      ? [
          { t: 50.8, x: 540, y: 1150, z: 1.0 },
          { t: 51.8, x: 540, y: 1140, z: 1.15 },
        ]
      : T < 53.85
        ? [
            { t: 51.8, x: 440, y: 1140, z: 1.25 },
            { t: 53.85, x: 430, y: 1130, z: 1.38 },
          ]
        : T < 56.1
          ? [
              { t: 53.85, x: 700, y: 1140, z: 1.4 },
              { t: 56.1, x: 700, y: 1130, z: 1.5 },
            ]
          : [
              { t: 56.1, x: 560, y: 1160, z: 1.12 },
              { t: 57.3, x: 560, y: 1150, z: 1.18 },
            ];
  return (
    <Cam T={T} keys={keys}>
      <rect x={-500} y={-500} width={2080} height={3000} fill="#FFD49A" />
      <rect x={-500} y={1600} width={2080} height={1000} fill="#BDB6A8" />
      <Shop open={open}>
        <Actor
          who="abebe"
          look={ABEBE}
          T={T}
          x={540}
          y={1420}
          mood={end ? 'smug' : T > 53.85 ? 'nervous' : 'grin'}
          lookX={end || T > 53.85 ? 0.8 : T > 52 ? -0.7 : 0}
          turn={T > 53.85 ? 0.4 : T > 52 ? -0.4 : 0}
          armR={
            end ? { s: 110, e: 60 } : T < 51.8 ? { s: 120 + Math.sin(T * 6) * 8, e: 20 } : { s: 20, e: 30 }
          }
          armL={T < 51.8 ? { s: 120 + Math.cos(T * 6) * 8, e: 20 } : { s: 20, e: 30 }}
          holdR={
            end ? (
              <g transform="rotate(-30)">
                <PhoneSmall />
              </g>
            ) : undefined
          }
        />
      </Shop>
      {/* In front of the counter (the shop draws its floor over anything passed in). */}
      <g>
        {T > 51.8 && (
          <Actor
            who="mother"
            look={MOTHER}
            T={T}
            x={momX}
            y={1660}
            walk={momWalk ? T * 9 : undefined}
            mood={end ? 'grin' : 'proud'}
            tears={T > 52.6 && !end ? 0.6 : 0}
            lookX={0.7}
            turn={0.3}
            armR={
              !momWalk && !end
                ? limb(T, [
                    [52.45, 10, 20],
                    [52.8, 120, 30],
                  ])
                : { s: 12, e: 20 }
            }
            armL={end ? { s: 40, e: 140 } : { s: 12, e: 30 }}
          />
        )}
        {bro && (
          <Actor
            who="brother"
            look={BROTHER}
            T={T}
            x={820}
            y={broY}
            flip
            mood={end ? 'sad' : 'smug'}
            lookX={-0.6}
            turn={-0.3}
            armR={end ? { s: 8, e: 10 } : { s: 120, e: 40 }}
            armL={{ s: 30, e: 100 }}
            holdR={end ? undefined : <NewShoes />}
          />
        )}
        {T > 52.5 && T < 54 && <Hearts f={(T - 52.5) * 30} x={300} y={1000} />}
      </g>
    </Cam>
  );
}

// ------------------------------------------------------------------ the end card

function EndCard({ T }: { T: number }) {
  const since = (T - SC.end[0]) * 30;
  const pop = (d: number) => spring({ frame: since - d, fps: 30, config: { damping: 12, stiffness: 160 } });
  return (
    <g>
      <defs>
        <radialGradient id="end-bg" cx="0.5" cy="0.4" r="0.8">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="0.6" stopColor="#FFC72C" />
          <stop offset="1" stopColor="#E9A800" />
        </radialGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#end-bg)" />
      {Array.from({ length: 18 }, (_, i) => (
        <path
          key={i}
          d={`M540 700L${540 + Math.cos((i / 18) * Math.PI * 2 + T * 0.15) * 1800} ${700 + Math.sin((i / 18) * Math.PI * 2 + T * 0.15) * 1800}L${540 + Math.cos(((i + 0.45) / 18) * Math.PI * 2 + T * 0.15) * 1800} ${700 + Math.sin(((i + 0.45) / 18) * Math.PI * 2 + T * 0.15) * 1800}Z`}
          fill="#FFFFFF"
          opacity="0.13"
        />
      ))}
      <g transform={`translate(540 640) scale(${pop(0)}) rotate(${(1 - pop(0)) * -30})`}>
        <g transform="translate(-170 -170)">
          <Mark size={340} turn={since / 8} />
        </g>
      </g>
      <g transform={`translate(540 1010) scale(${pop(6)})`}>
        <text textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="118" fill="#16181D">
          እቁብህ በስልክህ
        </text>
      </g>
      <g transform={`translate(540 1150) scale(${pop(12)})`}>
        <text textAnchor="middle" fontFamily={WIDE} fontWeight="800" fontSize="76" fill="#16181D">
          — Digital Ekub
        </text>
      </g>
      <g transform={`translate(540 1290) scale(${pop(18)})`}>
        <rect x={-260} y={-56} width={520} height={100} rx={50} fill="#16181D" />
        <text y={12} textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="46" fill="#FFC72C">
          አሁኑኑ አውርድ
        </text>
      </g>
      <Person2
        look={ABEBE}
        x={200}
        y={800}
        scale={0.4}
        mood="wink"
        armR={{ s: 150 + Math.sin(T * 10) * 15, e: 20 }}
        blink={false}
      />
    </g>
  );
}
