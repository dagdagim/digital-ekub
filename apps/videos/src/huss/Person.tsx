import type { ReactNode } from 'react';
import { Cube, Shadow, shade } from './Block';

/**
 * Our own blocky people (no game's characters): a box head with a drawn face, a box body,
 * box arms that swing from the shoulder, box legs. Origin is the middle of the feet; one unit is
 * a pixel at scale 1, where a grown-up is about 620 tall.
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
  | 'proud';

export interface Look {
  skin: string;
  hair: 'cap' | 'short' | 'scarf' | 'braids' | 'netela';
  hairColor: string;
  top: string;
  topKind: 'hoodie' | 'tee' | 'dress' | 'kemis';
  bottom: string;
  shoes: string;
  sole?: string;
  logo?: boolean;
  woman?: boolean;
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

const INK = '#17181C';

export interface PersonProps {
  look: Look;
  mood?: Mood;
  x: number;
  y: number;
  scale?: number;
  /** Faces left instead of right. */
  flip?: boolean;
  /** Arm raise in degrees: 0 hangs down, 90 straight out, 170 up. Negative swings in front. */
  armL?: number;
  armR?: number;
  /** Walking: the step's phase in radians. */
  walk?: number;
  /** Upper body bob, in px (a beat dip, breathing). */
  bob?: number;
  /** Pupils: -1 left … 1 right; and up/down. */
  lookX?: number;
  lookY?: number;
  blink?: boolean;
  tilt?: number;
  /** Things held: drawn at the hand, turning with the arm. */
  holdR?: ReactNode;
  holdL?: ReactNode;
  /** 0–1: tears running, sweat, blush. */
  tears?: number;
  shadow?: boolean;
  squash?: number;
}

export function Person({
  look,
  mood = 'neutral',
  x,
  y,
  scale = 1,
  flip = false,
  armL = 6,
  armR = 6,
  walk,
  bob = 0,
  lookX = 0,
  lookY = 0,
  blink = false,
  tilt = 0,
  holdR,
  holdL,
  tears = 0,
  shadow = true,
  squash = 0,
}: PersonProps) {
  const swing = walk === undefined ? 0 : Math.sin(walk) * 20;
  const legLift = walk === undefined ? 0 : Math.abs(Math.cos(walk)) * 6;
  const sx = scale * (flip ? -1 : 1) * (1 + squash * 0.12);
  const sy = scale * (1 - squash * 0.12);
  const skirt = look.topKind === 'dress' || look.topKind === 'kemis';
  return (
    <g transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
      {shadow && <Shadow cx={20} cy={4} w={300} />}
      <g transform={`translate(0 ${-legLift})`}>
        {/* Far arm (our left), behind the body. */}
        <Arm side="L" look={look} raise={armL - swing} bob={bob} hold={holdL} />
        {skirt ? <Skirt look={look} /> : <Legs look={look} swing={swing} />}
        <Torso look={look} bob={bob} />
        <Arm side="R" look={look} raise={armR + swing} bob={bob} hold={holdR} />
        {look.hair === 'netela' && <Shawl look={look} bob={bob} />}
        <g transform={`translate(0 ${bob}) rotate(${tilt} 0 -420)`}>
          <Head look={look} mood={mood} lookX={lookX} lookY={lookY} blink={blink} tears={tears} />
        </g>
      </g>
    </g>
  );
}

function Legs({ look, swing }: { look: Look; swing: number }) {
  const leg = (lx: number, angle: number) => (
    <g transform={`rotate(${angle} ${lx + 35} -204)`}>
      <Cube x={lx} y={-204} w={70} h={172} d={56} color={look.bottom} r={4} />
      {/* Seam and cuff. */}
      <path d={`M${lx + 35} -196V-48`} stroke={shade(look.bottom, -0.25)} strokeWidth="2" opacity="0.5" />
      <rect x={lx} y={-58} width={70} height={10} fill={shade(look.bottom, -0.15)} />
      <Cube x={lx - 4} y={-40} w={80} h={40} d={64} color={look.shoes} r={8} />
      {look.sole && <rect x={lx - 4} y={-12} width={80} height={12} rx={4} fill={look.sole} />}
    </g>
  );
  return (
    <g>
      {leg(-76, swing)}
      {leg(6, -swing)}
    </g>
  );
}

function Skirt({ look }: { look: Look }) {
  const hem = look.topKind === 'kemis';
  return (
    <g>
      <Cube x={-60} y={-40} w={50} h={40} d={50} color={look.shoes} r={8} />
      <Cube x={14} y={-40} w={50} h={40} d={50} color={look.shoes} r={8} />
      <Cube x={-112} y={-214} w={224} h={178} d={96} color={look.bottom} r={10} />
      {hem && (
        <g>
          {/* Tilet: the woven border of a habesha kemis. */}
          <rect x={-112} y={-78} width={224} height={9} fill="#1E8A4C" />
          <rect x={-112} y={-69} width={224} height={7} fill="#F2C230" />
          <rect x={-112} y={-62} width={224} height={7} fill="#D33A2F" />
          <rect x={-14} y={-214} width={28} height={136} fill="#1E8A4C" opacity="0.85" />
          <rect x={-8} y={-214} width={16} height={136} fill="#F2C230" opacity="0.9" />
        </g>
      )}
    </g>
  );
}

function Torso({ look, bob }: { look: Look; bob: number }) {
  const c = look.top;
  return (
    <g transform={`translate(0 ${bob})`}>
      {look.topKind === 'hoodie' && (
        // The hood, bunched behind the neck.
        <Cube x={-84} y={-436} w={168} h={40} d={96} color={shade(c, -0.12)} r={16} />
      )}
      <Cube x={-100} y={-410} w={200} h={210} d={92} color={c} r={10}>
        {look.topKind === 'hoodie' && (
          <g>
            <path d="M-62 -410Q0 -372 62 -410" fill="none" stroke={shade(c, -0.25)} strokeWidth="12" />
            <path
              d="M-20 -392L-24 -350M20 -392L24 -350"
              stroke="#F4F5F7"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx={-24} cy={-346} r={5} fill="#F4F5F7" />
            <circle cx={24} cy={-346} r={5} fill="#F4F5F7" />
            <rect x={-70} y={-266} width={140} height={54} rx={12} fill={shade(c, -0.12)} />
            <path d="M-70 -266H70" stroke={shade(c, -0.3)} strokeWidth="3" />
            <rect x={-100} y={-216} width={200} height={16} rx={6} fill={shade(c, -0.18)} />
          </g>
        )}
        {look.topKind === 'tee' && <path d="M-34 -410L0 -372L34 -410Z" fill={shade(look.skin, -0.05)} />}
        {look.topKind === 'dress' && (
          <g>
            <path d="M-40 -410Q0 -360 40 -410" fill={shade(look.skin, -0.05)} />
            <rect x={-100} y={-232} width={200} height={14} fill={shade(c, -0.3)} />
          </g>
        )}
        {look.logo && <Coin cx={0} cy={-312} r={36} />}
      </Cube>
    </g>
  );
}

/** The gold coin on Abebe's hoodie: the app's pot with its six members. */
export function Coin({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const k = r / 34;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${k})`}>
      <circle r={34} fill="#B07A00" />
      <circle r={31} fill="url(#gold)" />
      <circle r={25} fill="none" stroke="#B07A00" strokeWidth="2" opacity="0.6" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d="M-5.5 -19A20 20 0 0 1 5.5 -19"
          transform={`rotate(${i * 60 + 30})`}
          stroke={INK}
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <circle r={6} fill={INK} />
    </g>
  );
}

function Arm({
  side,
  look,
  raise,
  bob,
  hold,
}: {
  side: 'L' | 'R';
  look: Look;
  raise: number;
  bob: number;
  hold?: ReactNode;
}) {
  const px = side === 'L' ? -128 : 128;
  const py = -396 + bob;
  const angle = side === 'L' ? raise : -raise;
  const sleeve = look.topKind === 'hoodie' ? 176 : look.topKind === 'kemis' ? 150 : 64;
  const sleeveColor = look.topKind === 'kemis' ? look.top : look.top;
  return (
    <g transform={`rotate(${angle} ${px} ${py})`}>
      <Cube x={px - 28} y={py - 10} w={56} h={196} d={56} color={look.skin} r={6} />
      <Cube x={px - 29} y={py - 12} w={58} h={sleeve} d={58} color={sleeveColor} r={8} />
      {look.topKind === 'hoodie' && (
        <rect x={px - 29} y={py + 150} width={58} height={14} fill={shade(look.top, -0.2)} />
      )}
      {hold && <g transform={`translate(${px} ${py + 196}) rotate(${-angle})`}>{hold}</g>}
    </g>
  );
}

function Shawl({ look, bob }: { look: Look; bob: number }) {
  const c = look.hairColor;
  return (
    <g transform={`translate(0 ${bob})`}>
      <path d="M-118 -420Q0 -380 118 -420L126 -300Q0 -250 -126 -300Z" fill={c} />
      <path d="M-118 -420Q0 -380 118 -420L126 -300Q0 -250 -126 -300Z" fill="url(#sheen)" />
      <path d="M-124 -312Q0 -262 124 -312" fill="none" stroke="#1E8A4C" strokeWidth="7" />
      <path d="M-124 -302Q0 -252 124 -302" fill="none" stroke="#F2C230" strokeWidth="5" />
      <path d="M-124 -294Q0 -244 124 -294" fill="none" stroke="#D33A2F" strokeWidth="5" />
    </g>
  );
}

function Head({
  look,
  mood,
  lookX,
  lookY,
  blink,
  tears,
}: {
  look: Look;
  mood: Mood;
  lookX: number;
  lookY: number;
  blink: boolean;
  tears: number;
}) {
  const hc = look.hairColor;
  return (
    <g>
      {/* Neck. */}
      <rect x={-28} y={-430} width={56} height={24} fill={shade(look.skin, -0.2)} />
      {look.hair === 'braids' && <Braid x={-112} color={hc} />}
      {look.hair === 'scarf' && <Cube x={-104} y={-560} w={208} h={120} d={116} color={hc} r={20} />}
      {look.hair === 'netela' && <Cube x={-106} y={-560} w={212} h={130} d={118} color={hc} r={22} />}
      <Cube x={-88} y={-580} w={176} h={162} d={100} color={look.skin} r={14}>
        <Face look={look} mood={mood} lookX={lookX} lookY={lookY} blink={blink} tears={tears} />
      </Cube>
      {look.hair === 'cap' && (
        <g>
          <Cube x={-94} y={-618} w={188} h={56} d={108} color={hc} r={16} />
          <path d="M-98 -564H100L118 -540H-116Z" fill={shade(hc, -0.25)} />
          <path d="M-98 -564H100" stroke={shade(hc, 0.3)} strokeWidth="3" />
          <circle cx={0} cy={-596} r={9} fill="#FFC72C" />
        </g>
      )}
      {look.hair === 'short' && (
        <g>
          <Cube x={-92} y={-600} w={184} h={40} d={106} color={hc} r={12} />
          <rect x={-88} y={-562} width={14} height={34} fill={hc} />
          <rect x={74} y={-562} width={14} height={34} fill={hc} />
        </g>
      )}
      {look.hair === 'braids' && (
        <g>
          <Cube x={-96} y={-606} w={192} h={52} d={112} color={hc} r={16} />
          <path d="M-88 -556Q-40 -530 20 -556" fill={hc} />
          <Braid x={92} color={hc} />
        </g>
      )}
      {look.hair === 'scarf' && (
        <g>
          <Cube x={-104} y={-618} w={208} h={66} d={118} color={hc} r={22}>
            {[-70, -30, 10, 50, 85].map((dx, i) => (
              <circle key={dx} cx={dx} cy={-590 + (i % 2) * 14} r={7} fill={shade(hc, 0.35)} />
            ))}
          </Cube>
          <Cube x={60} y={-650} w={46} h={40} d={40} color={shade(hc, -0.1)} r={14} />
          <rect x={-104} y={-560} width={18} height={110} rx={6} fill={hc} />
          <rect x={86} y={-560} width={18} height={110} rx={6} fill={hc} />
        </g>
      )}
      {look.hair === 'netela' && (
        <g>
          <Cube x={-108} y={-622} w={216} h={68} d={120} color={hc} r={24} />
          <rect x={-108} y={-560} width={20} height={130} rx={8} fill={hc} />
          <rect x={88} y={-560} width={20} height={130} rx={8} fill={hc} />
          <path d="M-108 -556H108" stroke="#1E8A4C" strokeWidth="5" />
          <path d="M-108 -550H108" stroke="#F2C230" strokeWidth="3" />
        </g>
      )}
      {look.woman && look.hair !== 'netela' && look.hair !== 'scarf' && (
        <circle cx={-92} cy={-450} r={9} fill="url(#gold)" />
      )}
    </g>
  );
}

function Braid({ x, color }: { x: number; color: string }) {
  return (
    <g>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={i}
          x={x + (i % 2) * 3}
          y={-566 + i * 34}
          width={20}
          height={32}
          rx={9}
          fill={i % 2 ? shade(color, 0.12) : color}
        />
      ))}
    </g>
  );
}

const EYE_Y = -506;

function Face({
  look,
  mood,
  lookX,
  lookY,
  blink,
  tears,
}: {
  look: Look;
  mood: Mood;
  lookX: number;
  lookY: number;
  blink: boolean;
  tears: number;
}) {
  const shock = mood === 'shock';
  const ew = shock ? 40 : 34;
  const eh = shock ? 54 : 42;
  const pw = shock ? 12 : 18;
  const ph = shock ? 14 : 24;
  const happyEyes = mood === 'happy' || mood === 'proud';
  const lid = mood === 'smug' || mood === 'sneaky' ? 0.5 : mood === 'nervous' ? 0.15 : 0;
  const skinLid = look.skin;

  const eye = (cx: number, closed: boolean) => {
    if (closed || blink) {
      return (
        <path
          d={`M${cx - 18} ${EYE_Y}Q${cx} ${EYE_Y - (happyEyes || closed ? 16 : 2)} ${cx + 18} ${EYE_Y}`}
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
          transform={`translate(${cx} ${EYE_Y}) scale(1.5)`}
          d="M0 10C-14 0-16-10-8-13C-4-14 -1-12 0-8C1-12 4-14 8-13C16-10 14 0 0 10Z"
          fill="#E0344B"
        />
      );
    }
    return (
      <g>
        <rect x={cx - ew / 2} y={EYE_Y - eh / 2} width={ew} height={eh} rx={ew / 2.4} fill="#FFFFFF" />
        <rect
          x={cx - pw / 2 + lookX * 7}
          y={EYE_Y - ph / 2 + lookY * 7 + 3}
          width={pw}
          height={ph}
          rx={pw / 2.2}
          fill={INK}
        />
        <circle cx={cx - 3 + lookX * 7} cy={EYE_Y - 4 + lookY * 7} r={4} fill="#FFFFFF" />
        {lid > 0 && (
          <rect
            x={cx - ew / 2 - 1}
            y={EYE_Y - eh / 2 - 1}
            width={ew + 2}
            height={eh * lid + 2}
            fill={skinLid}
          />
        )}
        {look.woman && (
          <path
            d={`M${cx + (cx < 0 ? -ew / 2 : ew / 2)} ${EYE_Y - eh / 2 + 6}l${cx < 0 ? -8 : 8} -8`}
            stroke={INK}
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  // Brows: [left angle, right angle, lift].
  const brows: Record<Mood, [number, number, number]> = {
    neutral: [0, 0, 0],
    happy: [-6, 6, 6],
    proud: [-6, 6, 4],
    grin: [-8, 8, 8],
    shock: [-14, 14, 18],
    sad: [16, -16, 4],
    cry: [18, -18, 6],
    smug: [8, -14, 4],
    sneaky: [14, -14, -4],
    love: [-6, 6, 6],
    nervous: [14, -14, 6],
    wink: [-8, 4, 6],
  };
  const [bl, br, lift] = brows[mood];
  const by = EYE_Y - 40 - lift;
  const lips = look.woman ? '#8E2638' : '#5A1E1E';

  return (
    <g>
      <circle
        cx={-56}
        cy={-462}
        r={16}
        fill="#E86A6A"
        opacity={mood === 'love' || mood === 'happy' ? 0.38 : 0.18}
      />
      <circle
        cx={56}
        cy={-462}
        r={16}
        fill="#E86A6A"
        opacity={mood === 'love' || mood === 'happy' ? 0.38 : 0.18}
      />
      <rect
        x={-58}
        y={by - 5}
        width={36}
        height={10}
        rx={5}
        fill={INK}
        transform={`rotate(${bl} -40 ${by})`}
      />
      <rect x={22} y={by - 5} width={36} height={10} rx={5} fill={INK} transform={`rotate(${br} 40 ${by})`} />
      {eye(-38, mood === 'happy' || mood === 'proud')}
      {eye(38, mood === 'happy' || mood === 'proud' || mood === 'wink')}
      <Mouth mood={mood} lips={lips} />
      {(mood === 'cry' || tears > 0) && (
        <g opacity={Math.max(tears, mood === 'cry' ? 1 : 0)}>
          <path
            d={`M-40 ${EYE_Y + 20}v${30 + tears * 30}`}
            stroke="#5FB7F0"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d={`M40 ${EYE_Y + 20}v${30 + tears * 30}`}
            stroke="#5FB7F0"
            strokeWidth="8"
            strokeLinecap="round"
          />
        </g>
      )}
      {mood === 'nervous' && (
        <path d="M80 -560c-8 12-10 20-2 24s12-8 2-24z" fill="#8FD3FF" stroke="#4BA3DA" strokeWidth="2" />
      )}
    </g>
  );
}

function Mouth({ mood, lips }: { mood: Mood; lips: string }) {
  const y = -452;
  switch (mood) {
    case 'shock':
      return (
        <g>
          <ellipse cx={0} cy={y + 4} rx={22} ry={28} fill="#3A0F12" />
          <ellipse cx={0} cy={y + 20} rx={13} ry={8} fill="#E0566A" />
        </g>
      );
    case 'happy':
    case 'love':
    case 'proud':
      return (
        <g>
          <path
            d={`M-34 ${y - 8}Q0 ${y - 4} 34 ${y - 8}Q30 ${y + 30} 0 ${y + 30}Q-30 ${y + 30} -34 ${y - 8}Z`}
            fill="#3A0F12"
          />
          <path
            d={`M-16 ${y + 22}Q0 ${y + 8} 16 ${y + 22}Q8 ${y + 30} 0 ${y + 30}Q-8 ${y + 30} -16 ${y + 22}Z`}
            fill="#E0566A"
          />
          <rect x={-24} y={y - 7} width={48} height={8} rx={3} fill="#FFFFFF" />
        </g>
      );
    case 'grin':
    case 'wink':
      return (
        <g>
          <path
            d={`M-42 ${y - 10}Q0 ${y - 2} 42 ${y - 10}Q36 ${y + 26} 0 ${y + 26}Q-36 ${y + 26} -42 ${y - 10}Z`}
            fill="#3A0F12"
          />
          <path d={`M-38 ${y - 8}Q0 ${y} 38 ${y - 8}L34 ${y + 6}Q0 ${y + 12} -34 ${y + 6}Z`} fill="#FFFFFF" />
        </g>
      );
    case 'sad':
    case 'cry':
      return (
        <path
          d={`M-24 ${y + 12}Q0 ${y - 10} 24 ${y + 12}`}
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
          d={`M-22 ${y + 4}Q8 ${y + 12} 28 ${y - 8}`}
          stroke={lips}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'nervous':
      return (
        <path
          d={`M-26 ${y + 4}q6.5 -8 13 0t13 0t13 0t13 0`}
          stroke={lips}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
        />
      );
    default:
      return (
        <path
          d={`M-20 ${y}Q0 ${y + 12} 20 ${y}`}
          stroke={lips}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
  }
}
