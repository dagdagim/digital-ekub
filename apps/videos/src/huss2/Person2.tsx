import type { ReactNode } from 'react';
import { Cube, Shadow, shade } from '../huss/Block';
import { Coin } from '../huss/Person';

/**
 * The v2 people: the same original blocky Abebe and friends, built finer. Arms bend at the
 * elbow and end in hands, legs bend at the knee and walk heel to toe, heads have ears, a nose,
 * lids and brows, and the mouth opens with the voice (`talk`, 0–1, from the line's loudness).
 * Origin is the middle of the feet; a grown-up is about 700 tall at scale 1.
 */

export type Mood =
  | 'neutral'
  | 'happy'
  | 'grin'
  | 'shock'
  | 'sad'
  | 'cry'
  | 'smug'
  | 'sneaky'
  | 'love'
  | 'nervous'
  | 'wink'
  | 'proud'
  | 'angry'
  | 'worried';

export interface Look {
  skin: string;
  hair: 'cap' | 'short' | 'scarf' | 'braids' | 'netela' | 'bald' | 'puff';
  hairColor: string;
  top: string;
  topKind: 'hoodie' | 'tee' | 'dress' | 'kemis' | 'jacket';
  bottom: string;
  shoes: string;
  sole?: string;
  logo?: boolean;
  woman?: boolean;
  beard?: string;
  glasses?: boolean;
  chain?: boolean;
}

export const ABEBE: Look = {
  skin: '#A8693A',
  hair: 'cap',
  hairColor: '#1F2633',
  top: '#169A57',
  topKind: 'hoodie',
  bottom: '#2D4F8E',
  shoes: '#F4F5F7',
  sole: '#169A57',
  logo: true,
};
export const BROTHER: Look = {
  skin: '#9A5F33',
  hair: 'short',
  hairColor: '#17181B',
  top: '#D8433A',
  topKind: 'tee',
  bottom: '#3A3F4A',
  shoes: '#F2C230',
  sole: '#16181D',
  chain: true,
};
export const COLLECTOR: Look = {
  skin: '#B47A4A',
  hair: 'scarf',
  hairColor: '#7A3C9E',
  top: '#B8456E',
  topKind: 'dress',
  bottom: '#B8456E',
  shoes: '#2A2A2E',
  woman: true,
  glasses: true,
};
export const SELAM: Look = {
  skin: '#8C5530',
  hair: 'braids',
  hairColor: '#24160E',
  top: '#F08A24',
  topKind: 'tee',
  bottom: '#3C5FA8',
  shoes: '#FFFFFF',
  sole: '#F08A24',
  woman: true,
};
export const MOTHER: Look = {
  skin: '#9E6438',
  hair: 'netela',
  hairColor: '#F7F2E6',
  top: '#F7F2E6',
  topKind: 'kemis',
  bottom: '#F7F2E6',
  shoes: '#6B4A2E',
  woman: true,
};
/** Ato Kebede, an older member of the old ekub. */
export const ELDER: Look = {
  skin: '#8E5A34',
  hair: 'bald',
  hairColor: '#2A2420',
  top: '#6B5A48',
  topKind: 'jacket',
  bottom: '#3B3A38',
  shoes: '#3A2A1E',
  beard: '#D9D4CC',
};
/** Tigist, another member, quick to argue. */
export const TIGIST: Look = {
  skin: '#93582F',
  hair: 'puff',
  hairColor: '#1C130D',
  top: '#1E9AA0',
  topKind: 'tee',
  bottom: '#2B2F3A',
  shoes: '#E9E3D8',
  woman: true,
};

const INK = '#17181C';

/** A limb's angles: `s` raises from the shoulder (0 hangs, 90 out, 170 up), `e` bends the elbow. */
export interface Limb {
  s: number;
  e: number;
}

export interface Person2Props {
  look: Look;
  mood?: Mood;
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  armL?: Limb;
  armR?: Limb;
  /** Walking: the step's phase in radians (one stride per 2π). */
  walk?: number;
  /** Sitting on a chair or bed edge. */
  sit?: boolean;
  bob?: number;
  /** Body lean in degrees, from the hips. */
  lean?: number;
  /** Head tilt in degrees, and turn (-1 left … 1 right): features slide across the face. */
  tilt?: number;
  turn?: number;
  lookX?: number;
  lookY?: number;
  blink?: boolean;
  /** 0–1: how open the mouth is with speech; viseme picks its shape. */
  talk?: number;
  viseme?: number;
  holdR?: ReactNode;
  holdL?: ReactNode;
  tears?: number;
  shadow?: boolean;
  squash?: number;
}

const HIP_Y = -258;
const SHOULDER_Y = -452;
const UPPER = 120;
const FORE = 112;

export function Person2({
  look,
  mood = 'neutral',
  x,
  y,
  scale = 1,
  flip = false,
  armL = { s: 6, e: 8 },
  armR = { s: 6, e: 8 },
  walk,
  sit = false,
  bob = 0,
  lean = 0,
  tilt = 0,
  turn = 0,
  lookX = 0,
  lookY = 0,
  blink = false,
  talk = 0,
  viseme = 0,
  holdR,
  holdL,
  tears = 0,
  shadow = true,
  squash = 0,
}: Person2Props) {
  const walking = walk !== undefined;
  const ph = walk ?? 0;
  const swing = walking ? Math.sin(ph) * 24 : 0;
  const stepBob = walking ? -Math.abs(Math.cos(ph)) * 10 : 0;
  const breathe = walking ? 0 : 0;
  const sx = scale * (flip ? -1 : 1) * (1 + squash * 0.12);
  const sy = scale * (1 - squash * 0.12);
  const skirt = look.topKind === 'dress' || look.topKind === 'kemis';
  const drop = sit ? 96 : 0;
  const upper = bob + stepBob + breathe + drop;
  return (
    <g transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
      {shadow && <Shadow cx={20} cy={4} w={sit ? 360 : 320} />}
      {sit ? (
        <SitLegs look={look} skirt={skirt} />
      ) : skirt ? (
        <SkirtLegs look={look} swing={swing} ph={ph} walking={walking} />
      ) : (
        <Legs look={look} ph={ph} walking={walking} />
      )}
      <g transform={`translate(0 ${upper}) rotate(${lean} 0 ${HIP_Y})`}>
        <Arm side="L" look={look} limb={{ s: armL.s - swing * 0.8, e: armL.e }} hold={holdL} />
        {skirt && !sit && <Skirt look={look} />}
        {skirt && sit && <SitSkirt look={look} />}
        <Torso look={look} />
        {look.hair === 'netela' && <Shawl look={look} />}
        <g transform={`rotate(${tilt} 0 -500)`}>
          <Head
            look={look}
            mood={mood}
            turn={turn}
            lookX={lookX}
            lookY={lookY}
            blink={blink}
            talk={talk}
            viseme={viseme}
            tears={tears}
          />
        </g>
        <Arm side="R" look={look} limb={{ s: armR.s + swing * 0.8, e: armR.e }} hold={holdR} />
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ legs

function Leg({
  look,
  lx,
  hip,
  knee,
  lift = 0,
  showThigh = true,
}: {
  look: Look;
  lx: number;
  hip: number;
  knee: number;
  lift?: number;
  showThigh?: boolean;
}) {
  const c = look.bottom;
  const shin = look.topKind === 'dress' || look.topKind === 'kemis' ? look.skin : c;
  return (
    <g transform={`translate(0 ${-lift}) rotate(${hip} ${lx} ${HIP_Y})`}>
      {showThigh && <Cube x={lx - 37} y={HIP_Y - 10} w={74} h={136} d={60} color={c} r={6} />}
      <g transform={`rotate(${knee} ${lx} ${HIP_Y + 124})`}>
        <Cube x={lx - 35} y={HIP_Y + 112} w={70} h={110} d={58} color={shin} r={6} />
        {shin === c && <rect x={lx - 35} y={HIP_Y + 206} width={70} height={14} fill={shade(c, -0.18)} />}
        <Shoe look={look} lx={lx} />
      </g>
    </g>
  );
}

function Shoe({ look, lx }: { look: Look; lx: number }) {
  const y = HIP_Y + 214;
  return (
    <g>
      <Cube x={lx - 38} y={y} w={96} h={44} d={66} color={look.shoes} r={12} />
      {look.sole && <rect x={lx - 38} y={y + 32} width={96} height={12} rx={5} fill={look.sole} />}
      {look.sole && (
        <path
          d={`M${lx - 14} ${y + 8}l18 10M${lx + 2} ${y + 6}l18 10`}
          stroke={shade(look.shoes, -0.3)}
          strokeWidth="4"
        />
      )}
    </g>
  );
}

function Legs({ look, ph, walking }: { look: Look; ph: number; walking: boolean }) {
  // Hip swings ±26°, the knee bends as the leg comes through, the planted foot stays down.
  const hip = (p: number) => (walking ? Math.sin(p) * 26 : 0);
  const knee = (p: number) => (walking ? Math.max(0, Math.sin(p - 1.2)) * 46 + 4 : 2);
  const lift = (p: number) => (walking ? Math.max(0, Math.sin(p - 0.6)) * 14 : 0);
  return (
    <g>
      <Leg
        look={look}
        lx={-44}
        hip={-hip(ph + Math.PI)}
        knee={knee(ph + Math.PI)}
        lift={lift(ph + Math.PI)}
      />
      <Leg look={look} lx={44} hip={-hip(ph)} knee={knee(ph)} lift={lift(ph)} />
    </g>
  );
}

function SkirtLegs({ look, ph, walking }: { look: Look; swing: number; ph: number; walking: boolean }) {
  const step = (p: number) => (walking ? Math.sin(p) * 22 : 0);
  return (
    <g>
      <g transform={`translate(${step(ph + Math.PI)} 0)`}>
        <Cube x={-70} y={-120} w={60} h={90} d={52} color={look.skin} r={6} />
        <Cube x={-76} y={-44} w={82} h={44} d={60} color={look.shoes} r={12} />
      </g>
      <g transform={`translate(${step(ph)} 0)`}>
        <Cube x={14} y={-120} w={60} h={90} d={52} color={look.skin} r={6} />
        <Cube x={8} y={-44} w={82} h={44} d={60} color={look.shoes} r={12} />
      </g>
    </g>
  );
}

function SitLegs({ look, skirt }: { look: Look; skirt: boolean }) {
  // Thighs come toward us (short, deep blocks), shins hang straight down.
  const c = skirt ? look.bottom : look.bottom;
  const shin = skirt ? look.skin : look.bottom;
  return (
    <g>
      {[-48, 48].map((lx) => (
        <g key={lx}>
          <Cube x={lx - 38} y={-150} w={76} h={110} d={56} color={shin} r={6} />
          <Cube x={lx - 42} y={-44} w={94} h={44} d={64} color={look.shoes} r={12} />
          {look.sole && <rect x={lx - 42} y={-12} width={94} height={12} rx={5} fill={look.sole} />}
          {!skirt && <Cube x={lx - 40} y={-196} w={80} h={56} d={110} color={c} r={8} />}
        </g>
      ))}
    </g>
  );
}

function Skirt({ look }: { look: Look }) {
  const hem = look.topKind === 'kemis';
  return (
    <g>
      <Cube x={-118} y={-282} w={236} h={172} d={100} color={look.bottom} r={12} />
      <path
        d="M-60 -270V-116M0 -270V-112M60 -270V-116"
        stroke={shade(look.bottom, -0.12)}
        strokeWidth="4"
        opacity="0.6"
      />
      {hem && <Tilet x={-118} y={-150} w={236} />}
    </g>
  );
}

function SitSkirt({ look }: { look: Look }) {
  return (
    <g>
      <Cube x={-124} y={-290} w={248} h={150} d={140} color={look.bottom} r={14} />
      {look.topKind === 'kemis' && <Tilet x={-124} y={-176} w={248} />}
    </g>
  );
}

/** Tilet: the woven border of a habesha kemis. */
function Tilet({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={10} fill="#1E8A4C" />
      <rect x={x} y={y + 10} width={w} height={8} fill="#F2C230" />
      <rect x={x} y={y + 18} width={w} height={8} fill="#D33A2F" />
      {Array.from({ length: Math.floor(w / 24) }, (_, i) => (
        <path key={i} d={`M${x + 6 + i * 24} ${y + 14}l6 -4 6 4 -6 4z`} fill="#D33A2F" />
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ body

function Torso({ look }: { look: Look }) {
  const c = look.top;
  const kind = look.topKind;
  const top = SHOULDER_Y - 18;
  const h = 216;
  return (
    <g>
      {kind === 'hoodie' && (
        <Cube x={-88} y={top - 24} w={176} h={44} d={100} color={shade(c, -0.12)} r={18} />
      )}
      {/* Belt and waistband, behind the top so only their lower edge shows. */}
      {(kind === 'tee' || kind === 'jacket') && !look.woman && (
        <Cube x={-114} y={HIP_Y - 12} w={228} h={20} d={96} color={shade(look.bottom, -0.2)} r={4} />
      )}
      {kind === 'tee' && look.woman && (
        <Cube x={-112} y={HIP_Y - 12} w={224} h={28} d={94} color={look.bottom} r={6} />
      )}
      {/* Neck. */}
      <rect x={-30} y={top - 40} width={60} height={46} fill={shade(look.skin, -0.22)} />
      <Cube x={-112} y={top} w={224} h={h} d={96} color={c} r={14}>
        {kind === 'hoodie' && (
          <g>
            <path
              d={`M-66 ${top}Q0 ${top + 40} 66 ${top}`}
              fill="none"
              stroke={shade(c, -0.25)}
              strokeWidth="13"
            />
            <path
              d={`M-22 ${top + 16}L-26 ${top + 66}M22 ${top + 16}L26 ${top + 66}`}
              stroke="#F4F5F7"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <rect x={-30} y={top + 62} width={9} height={14} rx={3} fill="#C9CDD3" />
            <rect x={21} y={top + 62} width={9} height={14} rx={3} fill="#C9CDD3" />
            {/* Kangaroo pocket and the rib at the hem. */}
            <path
              d={`M-74 ${top + h - 76}H74L84 ${top + h - 20}H-84Z`}
              fill={shade(c, -0.1)}
              stroke={shade(c, -0.28)}
              strokeWidth="3"
            />
            <rect x={-112} y={top + h - 18} width={224} height={18} rx={6} fill={shade(c, -0.2)} />
            {/* Folds. */}
            <path
              d={`M-90 ${top + 40}q14 40 4 90M92 ${top + 50}q-12 30 -2 70`}
              stroke={shade(c, -0.15)}
              strokeWidth="4"
              fill="none"
            />
          </g>
        )}
        {kind === 'tee' && (
          <g>
            <path d={`M-38 ${top}L0 ${top + 38}L38 ${top}Z`} fill={shade(look.skin, -0.05)} />
            <path
              d={`M-40 ${top}L0 ${top + 40}L40 ${top}`}
              fill="none"
              stroke={shade(c, -0.25)}
              strokeWidth="6"
            />
            <path d={`M-96 ${top + 60}q20 70 0 140`} stroke={shade(c, -0.14)} strokeWidth="4" fill="none" />
          </g>
        )}
        {kind === 'dress' && (
          <g>
            <path d={`M-44 ${top}Q0 ${top + 52} 44 ${top}`} fill={shade(look.skin, -0.05)} />
            <rect x={-112} y={top + h - 32} width={224} height={14} fill={shade(c, -0.3)} />
            {[-70, -20, 30, 80].map((dx, i) => (
              <circle key={dx} cx={dx} cy={top + 80 + (i % 2) * 40} r={8} fill={shade(c, 0.35)} />
            ))}
          </g>
        )}
        {kind === 'kemis' && (
          <g>
            <path d={`M-40 ${top}Q0 ${top + 46} 40 ${top}`} fill={shade(look.skin, -0.05)} />
            <rect x={-16} y={top + 30} width={32} height={h - 30} fill="#1E8A4C" opacity="0.85" />
            <rect x={-9} y={top + 30} width={18} height={h - 30} fill="#F2C230" opacity="0.9" />
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={`M0 ${top + 50 + i * 34}l8 -8 8 8 -8 8z`}
                transform="translate(-8 0)"
                fill="#D33A2F"
              />
            ))}
          </g>
        )}
        {kind === 'jacket' && (
          <g>
            <path d={`M-30 ${top}L0 ${top + 70}L30 ${top}Z`} fill="#EFE9DE" />
            <path
              d={`M-62 ${top}L-8 ${top + 120}L-8 ${top + h}M62 ${top}L8 ${top + 120}L8 ${top + h}`}
              stroke={shade(c, -0.3)}
              strokeWidth="7"
              fill="none"
            />
            <circle cx={-18} cy={top + 140} r={6} fill={shade(c, -0.4)} />
            <circle cx={-18} cy={top + 180} r={6} fill={shade(c, -0.4)} />
            <rect x={50} y={top + 70} width={40} height={8} fill={shade(c, -0.3)} />
          </g>
        )}
        {look.logo && <Coin cx={0} cy={top + 96} r={38} />}
        {look.chain && (
          <g>
            <path
              d={`M-34 ${top + 2}Q0 ${top + 78} 34 ${top + 2}`}
              fill="none"
              stroke="#E8B923"
              strokeWidth="6"
            />
            <circle cx={0} cy={top + 52} r={10} fill="url(#gold)" />
          </g>
        )}
      </Cube>
    </g>
  );
}

function Arm({ side, look, limb, hold }: { side: 'L' | 'R'; look: Look; limb: Limb; hold?: ReactNode }) {
  const px = side === 'L' ? -136 : 136;
  const py = SHOULDER_Y;
  const a1 = side === 'L' ? limb.s : -limb.s;
  const a2 = side === 'L' ? -limb.e : limb.e;
  const kind = look.topKind;
  const longSleeve = kind === 'hoodie' || kind === 'kemis' || kind === 'jacket';
  const sleeve = kind === 'dress' ? 84 : kind === 'tee' ? 70 : UPPER + 10;
  const c = look.top;
  const ex = px;
  const ey = py + UPPER;
  return (
    <g transform={`rotate(${a1} ${px} ${py})`}>
      <Cube x={px - 28} y={py - 12} w={56} h={UPPER + 12} d={56} color={look.skin} r={8} />
      <Cube x={px - 30} y={py - 16} w={60} h={sleeve} d={60} color={c} r={10} />
      {kind === 'tee' && (
        <rect x={px - 30} y={py + sleeve - 26} width={60} height={10} fill={shade(c, -0.18)} />
      )}
      <g transform={`rotate(${a2} ${ex} ${ey})`}>
        <Cube x={ex - 26} y={ey - 10} w={52} h={FORE + 10} d={52} color={longSleeve ? c : look.skin} r={8} />
        {longSleeve && (
          <rect x={ex - 26} y={ey + FORE - 18} width={52} height={14} rx={4} fill={shade(c, -0.2)} />
        )}
        {/* The hand: a palm block and a thumb. */}
        <Cube x={ex - 25} y={ey + FORE - 4} w={50} h={52} d={40} color={look.skin} r={14} />
        <Cube
          x={side === 'R' ? ex - 34 : ex + 16}
          y={ey + FORE + 8}
          w={18}
          h={28}
          d={16}
          color={shade(look.skin, -0.06)}
          r={8}
        />
        <path
          d={`M${ex - 14} ${ey + FORE + 34}h28`}
          stroke={shade(look.skin, -0.3)}
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.6"
        />
        {hold && <g transform={`translate(${ex} ${ey + FORE + 26}) rotate(${-(a1 + a2)})`}>{hold}</g>}
      </g>
    </g>
  );
}

function Shawl({ look }: { look: Look }) {
  const c = look.hairColor;
  return (
    <g>
      <path d="M-126 -476Q0 -430 126 -476L136 -330Q0 -276 -136 -330Z" fill={c} />
      <path d="M-126 -476Q0 -430 126 -476L136 -330Q0 -276 -136 -330Z" fill="url(#sheen)" />
      <path d="M-134 -342Q0 -288 134 -342" fill="none" stroke="#1E8A4C" strokeWidth="8" />
      <path d="M-134 -331Q0 -277 134 -331" fill="none" stroke="#F2C230" strokeWidth="5" />
      <path d="M-134 -322Q0 -268 134 -322" fill="none" stroke="#D33A2F" strokeWidth="5" />
    </g>
  );
}

// ------------------------------------------------------------------ head

const HEAD_TOP = -690;
const HEAD_H = 186;
const EYE_Y = -612;
const MOUTH_Y = -540;

function Head({
  look,
  mood,
  turn,
  lookX,
  lookY,
  blink,
  talk,
  viseme,
  tears,
}: {
  look: Look;
  mood: Mood;
  turn: number;
  lookX: number;
  lookY: number;
  blink: boolean;
  talk: number;
  viseme: number;
  tears: number;
}) {
  const hc = look.hairColor;
  const skin = look.skin;
  const w = 196;
  const x0 = -98;
  return (
    <g>
      {look.hair === 'braids' && <Braid x={-118} color={hc} />}
      {look.hair === 'scarf' && <Cube x={-112} y={HEAD_TOP + 30} w={224} h={128} d={120} color={hc} r={22} />}
      {look.hair === 'netela' && (
        <Cube x={-114} y={HEAD_TOP + 30} w={228} h={140} d={122} color={hc} r={24} />
      )}
      <Cube x={x0} y={HEAD_TOP} w={w} h={HEAD_H} d={112} color={skin} r={18}>
        {/* Jaw shadow and a cheek light give the box some face shape. */}
        <rect x={x0} y={HEAD_TOP + HEAD_H - 30} width={w} height={30} rx={14} fill="#000" opacity="0.08" />
        <Ear skin={skin} />
        <Face
          look={look}
          mood={mood}
          turn={turn}
          lookX={lookX}
          lookY={lookY}
          blink={blink}
          talk={talk}
          viseme={viseme}
          tears={tears}
        />
      </Cube>
      <HairTop look={look} />
    </g>
  );
}

/** The near ear, on the head's right side face. */
function Ear({ skin }: { skin: string }) {
  const x = 98 + 26;
  const y = EYE_Y + 4;
  return (
    <g>
      <path d={`M${x} ${y - 30}l22 -16v52l-22 16z`} fill={shade(skin, -0.12)} />
      <path d={`M${x + 6} ${y - 20}l10 -7v32l-10 7z`} fill={shade(skin, -0.32)} />
    </g>
  );
}

function HairTop({ look }: { look: Look }) {
  const hc = look.hairColor;
  switch (look.hair) {
    case 'cap':
      return (
        <g>
          <Cube x={-104} y={HEAD_TOP - 40} w={208} h={60} d={118} color={hc} r={18}>
            <path
              d={`M-60 ${HEAD_TOP - 34}V${HEAD_TOP + 18}M60 ${HEAD_TOP - 34}V${HEAD_TOP + 18}`}
              stroke={shade(hc, 0.12)}
              strokeWidth="3"
            />
            <circle cx={0} cy={HEAD_TOP - 10} r={11} fill="#FFC72C" />
            <circle cx={0} cy={HEAD_TOP - 10} r={5} fill={INK} />
          </Cube>
          {/* The brim, out toward us, and its shadow on the brow. */}
          <path d={`M-106 ${HEAD_TOP + 18}H106L128 ${HEAD_TOP + 44}H-124Z`} fill={shade(hc, -0.22)} />
          <path d={`M-106 ${HEAD_TOP + 18}H106`} stroke={shade(hc, 0.3)} strokeWidth="3" />
          <rect x={-98} y={HEAD_TOP + 44} width={196} height={14} fill="#000" opacity="0.12" />
        </g>
      );
    case 'short':
      return (
        <g>
          <Cube x={-102} y={HEAD_TOP - 26} w={204} h={46} d={116} color={hc} r={14} />
          <rect x={-98} y={HEAD_TOP + 14} width={16} height={42} fill={hc} />
          <rect x={82} y={HEAD_TOP + 14} width={16} height={42} fill={hc} />
          <path
            d={`M-40 ${HEAD_TOP - 20}l18 -8M10 ${HEAD_TOP - 22}l18 -8`}
            stroke={shade(hc, 0.25)}
            strokeWidth="4"
          />
        </g>
      );
    case 'braids':
      return (
        <g>
          <Cube x={-106} y={HEAD_TOP - 30} w={212} h={58} d={120} color={hc} r={18} />
          {[-80, -50, -20, 10, 40, 70].map((dx) => (
            <path key={dx} d={`M${dx} ${HEAD_TOP - 26}v50`} stroke={shade(hc, 0.18)} strokeWidth="4" />
          ))}
          <path d={`M-98 ${HEAD_TOP + 26}Q-44 ${HEAD_TOP + 52} 24 ${HEAD_TOP + 26}`} fill={hc} />
          <Braid x={98} color={hc} />
          <circle cx={-104} cy={-520} r={10} fill="url(#gold)" />
        </g>
      );
    case 'scarf':
      return (
        <g>
          <Cube x={-114} y={HEAD_TOP - 34} w={228} h={74} d={124} color={hc} r={24}>
            {[-80, -40, 0, 40, 80].map((dx, i) => (
              <circle key={dx} cx={dx} cy={HEAD_TOP - 4 + (i % 2) * 16} r={8} fill={shade(hc, 0.35)} />
            ))}
          </Cube>
          <Cube x={64} y={HEAD_TOP - 70} w={50} h={44} d={44} color={shade(hc, -0.1)} r={16} />
          <rect x={-114} y={HEAD_TOP + 34} width={20} height={124} rx={8} fill={hc} />
          <rect x={94} y={HEAD_TOP + 34} width={20} height={124} rx={8} fill={hc} />
        </g>
      );
    case 'netela':
      return (
        <g>
          <Cube x={-118} y={HEAD_TOP - 36} w={236} h={76} d={126} color={hc} r={26} />
          <rect x={-118} y={HEAD_TOP + 34} width={22} height={150} rx={8} fill={hc} />
          <rect x={96} y={HEAD_TOP + 34} width={22} height={150} rx={8} fill={hc} />
          <path d={`M-118 ${HEAD_TOP + 34}H118`} stroke="#1E8A4C" strokeWidth="6" />
          <path d={`M-118 ${HEAD_TOP + 41}H118`} stroke="#F2C230" strokeWidth="4" />
        </g>
      );
    case 'bald':
      return (
        <g>
          <rect x={-98} y={HEAD_TOP + 40} width={14} height={50} fill={shade(hc, 0.5)} opacity="0.8" />
          <rect x={84} y={HEAD_TOP + 40} width={14} height={50} fill={shade(hc, 0.5)} opacity="0.8" />
          <ellipse cx={-30} cy={HEAD_TOP + 14} rx={30} ry={8} fill="#fff" opacity="0.25" />
        </g>
      );
    case 'puff':
      return (
        <g>
          <Cube x={-102} y={HEAD_TOP - 22} w={204} h={44} d={116} color={hc} r={16} />
          <circle cx={10} cy={HEAD_TOP - 60} r={62} fill={hc} />
          <circle cx={-10} cy={HEAD_TOP - 76} r={30} fill={shade(hc, 0.15)} />
          <rect x={-40} y={HEAD_TOP - 18} width={100} height={12} rx={6} fill="#F2C230" />
        </g>
      );
  }
}

function Braid({ x, color }: { x: number; color: string }) {
  return (
    <g>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect
          key={i}
          x={x + (i % 2) * 3}
          y={HEAD_TOP + 20 + i * 34}
          width={22}
          height={32}
          rx={10}
          fill={i % 2 ? shade(color, 0.14) : color}
        />
      ))}
    </g>
  );
}

const BROWS: Record<Mood, [number, number, number]> = {
  neutral: [0, 0, 0],
  happy: [-6, 6, 6],
  proud: [-6, 6, 4],
  grin: [-8, 8, 8],
  shock: [-14, 14, 20],
  sad: [16, -16, 4],
  cry: [18, -18, 6],
  smug: [8, -14, 4],
  sneaky: [14, -14, -4],
  love: [-6, 6, 6],
  nervous: [14, -14, 6],
  wink: [-8, 4, 6],
  angry: [-18, 18, -8],
  worried: [14, -14, 8],
};

function Face({
  look,
  mood,
  turn,
  lookX,
  lookY,
  blink,
  talk,
  viseme,
  tears,
}: {
  look: Look;
  mood: Mood;
  turn: number;
  lookX: number;
  lookY: number;
  blink: boolean;
  talk: number;
  viseme: number;
  tears: number;
}) {
  const fx = turn * 18;
  const shock = mood === 'shock';
  const ew = shock ? 42 : 36;
  const eh = shock ? 54 : 42;
  const happyEyes = mood === 'happy' || mood === 'proud';
  const lid =
    mood === 'smug' || mood === 'sneaky'
      ? 0.48
      : mood === 'angry'
        ? 0.3
        : mood === 'nervous' || mood === 'worried'
          ? 0.14
          : 0.06;
  const [bl, br, lift] = BROWS[mood];
  const by = EYE_Y - 40 - lift;
  const brow = shade(
    look.hairColor === '#F7F2E6' ? '#3A2A20' : look.hair === 'bald' ? '#2A2420' : look.hairColor,
    -0.1,
  );
  const lx = (x: number) => x + fx;

  const eye = (cx: number, closed: boolean) => {
    if (closed || blink) {
      return (
        <path
          d={`M${cx - 19} ${EYE_Y}Q${cx} ${EYE_Y - (happyEyes || closed ? 16 : 3)} ${cx + 19} ${EYE_Y}`}
          stroke={INK}
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (mood === 'love') {
      return (
        <path
          transform={`translate(${cx} ${EYE_Y}) scale(1.6)`}
          d="M0 10C-14 0-16-10-8-13C-4-14 -1-12 0-8C1-12 4-14 8-13C16-10 14 0 0 10Z"
          fill="#E0344B"
        />
      );
    }
    const px = cx + lookX * 8;
    const py = EYE_Y + lookY * 7 + 2;
    const iris = shock ? 11 : 14;
    return (
      <g>
        <rect x={cx - ew / 2} y={EYE_Y - eh / 2} width={ew} height={eh} rx={ew / 2.3} fill="#FBFAF7" />
        <circle cx={px} cy={py} r={iris} fill="#4A2A14" />
        <circle cx={px} cy={py} r={iris * 0.58} fill={INK} />
        <circle cx={px - 4} cy={py - 5} r={4.5} fill="#FFFFFF" />
        <circle cx={px + 4} cy={py + 4} r={2} fill="#FFFFFF" opacity="0.7" />
        {/* Upper lid with its lash line. */}
        <rect
          x={cx - ew / 2 - 2}
          y={EYE_Y - eh / 2 - 2}
          width={ew + 4}
          height={eh * lid + 4}
          fill={look.skin}
        />
        <path
          d={`M${cx - ew / 2 - 1} ${EYE_Y - eh / 2 + eh * lid + 2}H${cx + ew / 2 + 1}`}
          stroke={INK}
          strokeWidth="4"
          strokeLinecap="round"
        />
        {look.woman && (
          <path
            d={`M${cx + (cx < fx ? -ew / 2 : ew / 2)} ${EYE_Y - eh / 2 + eh * lid + 2}l${cx < fx ? -9 : 9} -8`}
            stroke={INK}
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  const blush = mood === 'love' || mood === 'happy' || mood === 'proud' ? 0.4 : 0.16;
  return (
    <g>
      <ellipse cx={lx(-62)} cy={-566} rx={20} ry={13} fill="#E86A6A" opacity={blush} />
      <ellipse cx={lx(62)} cy={-566} rx={20} ry={13} fill="#E86A6A" opacity={blush} />
      <rect
        x={lx(-62)}
        y={by - 6}
        width={40}
        height={12}
        rx={6}
        fill={brow}
        transform={`rotate(${bl} ${lx(-42)} ${by})`}
      />
      <rect
        x={lx(22)}
        y={by - 6}
        width={40}
        height={12}
        rx={6}
        fill={brow}
        transform={`rotate(${br} ${lx(42)} ${by})`}
      />
      {eye(lx(-42), happyEyes)}
      {eye(lx(42), happyEyes || mood === 'wink')}
      {/* Nose: a small block catching the light on top. */}
      <Cube x={lx(-12)} y={-592} w={24} h={30} d={14} color={shade(look.skin, -0.08)} r={7} noSheen />
      <path
        d={`M${lx(-10)} -560h20`}
        stroke={shade(look.skin, -0.35)}
        strokeWidth="3"
        strokeLinecap="round"
      />
      {look.beard && <Beard color={look.beard} fx={fx} />}
      <Mouth mood={mood} talk={talk} viseme={viseme} woman={!!look.woman} fx={fx} />
      {look.glasses && (
        <g fill="none" stroke="#3A2A20" strokeWidth="5">
          <rect x={lx(-68)} y={EYE_Y - 26} width={52} height={50} rx={14} />
          <rect x={lx(16)} y={EYE_Y - 26} width={52} height={50} rx={14} />
          <path d={`M${lx(-16)} ${EYE_Y - 6}h32`} />
          <rect
            x={lx(-64)}
            y={EYE_Y - 22}
            width={14}
            height={8}
            rx={4}
            fill="#FFFFFF"
            stroke="none"
            opacity="0.5"
          />
        </g>
      )}
      {(mood === 'cry' || tears > 0) && (
        <g opacity={Math.max(tears, mood === 'cry' ? 1 : 0)}>
          <path
            d={`M${lx(-42)} ${EYE_Y + 22}v${30 + tears * 40}`}
            stroke="#6CC2F5"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d={`M${lx(42)} ${EYE_Y + 22}v${30 + tears * 40}`}
            stroke="#6CC2F5"
            strokeWidth="9"
            strokeLinecap="round"
          />
        </g>
      )}
      {(mood === 'nervous' || mood === 'worried') && (
        <path d="M84 -664c-9 13-11 22-2 26s13-9 2-26z" fill="#8FD3FF" stroke="#4BA3DA" strokeWidth="2" />
      )}
      {mood === 'angry' && (
        <path
          d="M60 -680l10 14M76 -674l-4 16M88 -662l-14 6"
          stroke="#E0344B"
          strokeWidth="6"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function Beard({ color, fx }: { color: string; fx: number }) {
  return (
    <g>
      <path
        d={`M${-74 + fx} -566Q${-70 + fx} -508 ${fx} -504Q${70 + fx} -508 ${74 + fx} -566L${54 + fx} -548Q${fx} -530 ${-54 + fx} -548Z`}
        fill={color}
      />
      <path
        d={`M${-30 + fx} -556Q${fx} -566 ${30 + fx} -556`}
        stroke={color}
        strokeWidth="10"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * The mouth. Silent, it shows the mood; speaking, it opens with `talk` and changes shape with
 * `viseme` (0 wide "a/e", 1 round "o/u", 2 narrow "i/m"), keeping the mood's corners.
 */
function Mouth({
  mood,
  talk,
  viseme,
  woman,
  fx,
}: {
  mood: Mood;
  talk: number;
  viseme: number;
  woman: boolean;
  fx: number;
}) {
  const y = MOUTH_Y;
  const lips = woman ? '#8E2638' : '#5A1E1E';
  const cx = fx;
  const smile =
    mood === 'happy' || mood === 'grin' || mood === 'proud' || mood === 'love' || mood === 'wink'
      ? 1
      : mood === 'sad' || mood === 'cry' || mood === 'worried'
        ? -1
        : mood === 'angry'
          ? -0.6
          : 0;
  if (talk > 0.06 || mood === 'shock') {
    const open = mood === 'shock' ? Math.max(0.75, talk) : talk;
    const wide = viseme === 1 ? 26 : viseme === 2 ? 40 : 34 + smile * 6;
    const h = 6 + open * 36;
    const corner = -smile * 6;
    const d = `M${cx - wide} ${y + corner}Q${cx} ${y - 6 - smile * 2} ${cx + wide} ${y + corner}Q${cx + wide * 0.8} ${y + h} ${cx} ${y + h + 4}Q${cx - wide * 0.8} ${y + h} ${cx - wide} ${y + corner}Z`;
    return (
      <g>
        <path d={d} fill="#3A0F12" stroke={lips} strokeWidth="5" strokeLinejoin="round" />
        {open > 0.32 && (
          <rect x={cx - wide * 0.62} y={y - 3} width={wide * 1.24} height={7} rx={3} fill="#FFFFFF" />
        )}
        <ellipse cx={cx} cy={y + h - 2} rx={wide * 0.5} ry={Math.max(2, h * 0.22)} fill="#D8566A" />
      </g>
    );
  }
  switch (mood) {
    case 'happy':
    case 'love':
    case 'proud':
      return (
        <g>
          <path
            d={`M${cx - 36} ${y - 8}Q${cx} ${y - 2} ${cx + 36} ${y - 8}Q${cx + 30} ${y + 30} ${cx} ${y + 30}Q${cx - 30} ${y + 30} ${cx - 36} ${y - 8}Z`}
            fill="#3A0F12"
          />
          <path
            d={`M${cx - 16} ${y + 22}Q${cx} ${y + 8} ${cx + 16} ${y + 22}Q${cx + 8} ${y + 30} ${cx} ${y + 30}Q${cx - 8} ${y + 30} ${cx - 16} ${y + 22}Z`}
            fill="#E0566A"
          />
          <rect x={cx - 26} y={y - 7} width={52} height={8} rx={3} fill="#FFFFFF" />
        </g>
      );
    case 'grin':
    case 'wink':
      return (
        <g>
          <path
            d={`M${cx - 44} ${y - 12}Q${cx} ${y - 2} ${cx + 44} ${y - 12}Q${cx + 38} ${y + 26} ${cx} ${y + 26}Q${cx - 38} ${y + 26} ${cx - 44} ${y - 12}Z`}
            fill="#3A0F12"
          />
          <path
            d={`M${cx - 40} ${y - 10}Q${cx} ${y} ${cx + 40} ${y - 10}L${cx + 36} ${y + 6}Q${cx} ${y + 13} ${cx - 36} ${y + 6}Z`}
            fill="#FFFFFF"
          />
        </g>
      );
    case 'sad':
    case 'cry':
    case 'worried':
      return (
        <path
          d={`M${cx - 26} ${y + 12}Q${cx} ${y - 10} ${cx + 26} ${y + 12}`}
          stroke={lips}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'smug':
    case 'sneaky':
      return (
        <path
          d={`M${cx - 24} ${y + 4}Q${cx + 8} ${y + 12} ${cx + 30} ${y - 10}`}
          stroke={lips}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'angry':
      return <rect x={cx - 26} y={y} width={52} height={10} rx={5} fill={lips} />;
    case 'nervous':
      return (
        <path
          d={`M${cx - 28} ${y + 4}q7 -8 14 0t14 0t14 0t14 0`}
          stroke={lips}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
        />
      );
    default:
      return (
        <path
          d={`M${cx - 22} ${y}Q${cx} ${y + 12} ${cx + 22} ${y}`}
          stroke={lips}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
  }
}
