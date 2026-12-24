import type { ReactNode } from 'react';
import { Mark } from '../kit/Cards';
import { Cube, Cylinder, shade } from '../huss/Block';
import { AM, INK, WIDE } from '../huss/Sets';

/**
 * Places for the v2 mini-movie, all drawn here (1080 × 1920 scene space). BEFORE is night and
 * rain in Addis; AFTER is the same city in the sun. The colour grade on top does the rest.
 */

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ------------------------------------------------------------------ bedroom at night

/** Abebe's room at night: one lamp, rain on the window, a bed with a liftable mattress. */
export function NightRoom({
  t,
  lift = 0,
  doorOpen = 0,
  lightning = 0,
  money = 0,
  children,
  front,
}: {
  t: number;
  lift?: number;
  doorOpen?: number;
  lightning?: number;
  /** Notes visible under the lifted mattress (0–1). */
  money?: number;
  children?: ReactNode;
  front?: ReactNode;
}) {
  return (
    <g>
      <defs>
        <linearGradient id="nr-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4A4E5C" />
          <stop offset="1" stopColor="#3A3D48" />
        </linearGradient>
        <radialGradient id="nr-lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFD58A" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nr-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5A4030" />
          <stop offset="1" stopColor="#3A281C" />
        </linearGradient>
        <linearGradient id="nr-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B2433" />
          <stop offset="1" stopColor="#2E3B50" />
        </linearGradient>
      </defs>
      <rect x="-500" y="-500" width="2080" height="1820" fill="url(#nr-wall)" />
      {/* Damp patches and peeling paint. */}
      <ellipse cx="300" cy="260" rx="160" ry="90" fill="#353845" opacity="0.6" />
      <ellipse cx="860" cy="1120" rx="190" ry="70" fill="#33363F" opacity="0.5" />
      <path d="M130 600l30 -20 20 30 -26 14z" fill="#5C6070" />
      <rect x="-500" y="1320" width="2080" height="1100" fill="url(#nr-floor)" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M0 ${1380 + i * 95 + i * i * 8}H1080`}
          stroke="#2A1D14"
          strokeWidth="3"
          opacity="0.6"
        />
      ))}
      <rect y="1300" width="1080" height="24" fill="#2E2620" />
      {/* Window: night, rain running down, a lightning flash. */}
      <g>
        <rect x="610" y="250" width="380" height="460" rx="8" fill="#6B6F78" />
        <rect x="630" y="270" width="340" height="420" fill="url(#nr-night)" />
        <rect x="630" y="270" width="340" height="420" fill="#DCE8FF" opacity={lightning * 0.85} />
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={640 + i * 84}
            y={520 - (i % 2) * 80}
            width={72}
            height={170 + (i % 2) * 80}
            fill="#141A24"
            opacity="0.9"
          />
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect
            key={`w${i}`}
            x={652 + (i % 4) * 84}
            y={540 + Math.floor(i / 4) * 60}
            width={14}
            height={18}
            fill="#E8B860"
            opacity={i % 3 ? 0.7 : 0.25}
          />
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const x = 640 + rand(i) * 320;
          const y = 270 + ((t * (60 + rand(i + 9) * 90) + rand(i + 3) * 420) % 420);
          return (
            <path
              key={`d${i}`}
              d={`M${x} ${y}q-3 16 0 30`}
              stroke="#9FB4D0"
              strokeWidth="4"
              opacity="0.7"
              fill="none"
            />
          );
        })}
        <path d="M800 270V690M630 480H970" stroke="#6B6F78" strokeWidth="12" />
        {/* A thin curtain. */}
        <path d="M600 240H700Q670 480 700 740H600Z" fill="#7A3A3A" opacity="0.9" />
        <rect x="580" y="232" width="430" height="16" rx="6" fill="#2E2620" />
      </g>
      {/* Football poster and a calendar. */}
      <g transform="rotate(-4 240 420)">
        <rect x="140" y="300" width="200" height="250" fill="#C9C2B0" />
        <rect x="156" y="316" width="168" height="150" fill="#2C6E49" />
        <circle cx="240" cy="390" r="36" fill="#F0F0F0" />
        <text x="240" y="512" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="30" fill="#333">
          ቡና ጀበና
        </text>
      </g>
      {/* The door, on the left: opens inward toward us. */}
      <g>
        <rect x="40" y="700" width="300" height="620" fill="#1A1C22" />
        <rect x="40" y="700" width="300" height="620" fill="#FFE2A8" opacity={doorOpen * 0.25} />
        <g transform={`translate(40 700) scale(${1 - doorOpen * 0.75} 1)`}>
          <rect width="300" height="620" fill="#7B5A3E" />
          <rect x="30" y="40" width="240" height="240" fill="#6E4F35" />
          <rect x="30" y="320" width="240" height="260" fill="#6E4F35" />
          <circle cx="262" cy="330" r="12" fill="#C9A85A" />
        </g>
        <rect x="28" y="688" width="324" height="16" fill="#3A2C20" />
      </g>
      {/* Lamp on a stool, and its pool of light. */}
      <circle cx="420" cy="1040" r="420" fill="url(#nr-lamp)" />
      <Cube x={360} y={1180} w={120} h={140} d={70} color="#6B4A30" r={6} />
      <Cylinder cx={420} by={1180} rx={14} h={90} color="#3A3A3A" />
      <path d="M360 1090L480 1090L456 1020L384 1020Z" fill="#F2D49A" />
      <ellipse cx="420" cy="1090" rx="60" ry="10" fill="#FFF1C9" />
      <Bed lift={lift} money={money} />
      {children}
      {front}
    </g>
  );
}

function Bed({ lift, money }: { lift: number; money: number }) {
  return (
    <g>
      <Cube x={520} y={1190} w={520} h={170} d={220} color="#5A3A26" r={8} />
      <Cube x={1000} y={980} w={50} h={380} d={220} color="#4A2E1C" r={6} />
      {/* The notes, hidden between the mattress and the frame. */}
      {money > 0 && (
        <g opacity={money}>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={600 + i * 46}
              y={1168 - i * 4}
              width={90}
              height={26}
              rx={4}
              fill="#6FAF6A"
              stroke="#3E7A3A"
              strokeWidth="3"
              transform={`rotate(${-6 + i * 5} ${640 + i * 46} 1180)`}
            />
          ))}
        </g>
      )}
      <g transform={`rotate(${-lift * 17} 1030 1190)`}>
        <Cube x={528} y={1118} w={500} h={76} d={210} color="#C9CED6" r={14}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect key={i} x={544 + i * 60} y={1124} width={24} height={64} fill="#8E9AAE" opacity="0.5" />
          ))}
        </Cube>
        {/* Blanket and pillow. */}
        <path d="M528 1118H760L740 1200H528Z" fill="#7A3A3A" opacity="0.9" />
        <Cube x={880} y={1076} w={120} h={44} d={150} color="#E6E2D8" r={18} />
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ rainy courtyard

/** A gibi on a rainy afternoon: tin roof, blue door, a tarp dripping, plastic chairs, puddles. */
export function Courtyard({ t, children, front }: { t: number; children?: ReactNode; front?: ReactNode }) {
  return (
    <g>
      <defs>
        <linearGradient id="cy-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6E7785" />
          <stop offset="1" stopColor="#A3AAB4" />
        </linearGradient>
        <linearGradient id="cy-mud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6A5A4A" />
          <stop offset="1" stopColor="#4E4034" />
        </linearGradient>
      </defs>
      <rect x="-500" y="-500" width="2080" height="1600" fill="url(#cy-sky)" />
      {/* Far city, blurred by rain. */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={i}
          x={i * 190 - 20}
          y={420 + (i % 3) * 60}
          width={170}
          height={600}
          fill="#7D8693"
          opacity="0.6"
        />
      ))}
      <path d="M0 560Q540 640 1080 520" stroke="#3A3E46" strokeWidth="3" fill="none" />
      {/* The house: a mud-plastered wall, blue door and window, corrugated tin roof. */}
      <Cube x={-20} y={640} w={1120} h={500} d={40} color="#B8A68E" r={2}>
        <rect x={120} y={820} width={170} height={320} fill="#2D5E9E" />
        <rect x={135} y={835} width={140} height={140} fill="#3A6FB0" />
        <rect x={620} y={820} width={260} height={170} fill="#2D5E9E" />
        <path d="M750 820V990M620 905H880" stroke="#244E85" strokeWidth="10" />
        <rect x={-20} y={1100} width={1120} height={40} fill="#8E7E68" />
      </Cube>
      {/* Tin roof edge with ridges and rust. */}
      <path d="M-40 600L1120 600L1120 660L-40 660Z" fill="#8F9499" />
      {Array.from({ length: 40 }, (_, i) => (
        <rect key={i} x={-40 + i * 30} y={600} width={14} height={60} fill="#A6ABB0" />
      ))}
      <path d="M200 600h90v60h-90zM700 600h60v60h-60z" fill="#8A5A3A" opacity="0.5" />
      {/* Water running off the roof. */}
      {Array.from({ length: 22 }, (_, i) => {
        const x = -20 + i * 52;
        const y = 660 + ((t * 900 + rand(i) * 400) % 460);
        return <path key={`r${i}`} d={`M${x} ${y}v40`} stroke="#C9D6E6" strokeWidth="5" opacity="0.6" />;
      })}
      {/* Tarp over the meeting, sagging. */}
      <path d="M60 720Q540 830 1020 720L1000 760Q540 880 80 760Z" fill="#2E6FA8" />
      <path d="M60 720Q540 830 1020 720" stroke="#245A8A" strokeWidth="6" fill="none" />
      <rect x="76" y="740" width="12" height="640" fill="#5A4A38" />
      <rect x="990" y="740" width="12" height="640" fill="#5A4A38" />
      {/* Ground: mud, with puddles that ripple. */}
      <rect x="-500" y="1140" width="2080" height="1300" fill="url(#cy-mud)" />
      {[
        [220, 1640, 180],
        [760, 1520, 150],
        [520, 1800, 220],
      ].map(([px, py, r], i) => (
        <g key={`p${i}`}>
          <ellipse cx={px} cy={py} rx={r} ry={r! * 0.22} fill="#7D8896" opacity="0.8" />
          <ellipse cx={px! - 20} cy={py! - 6} rx={r! * 0.6} ry={r! * 0.08} fill="#C2CCD8" opacity="0.4" />
          {[0, 1].map((k) => {
            const ph = (t * 1.3 + k * 0.5 + i * 0.3) % 1;
            return (
              <ellipse
                key={k}
                cx={px! + (rand(i * 5 + k + Math.floor(t * 1.3)) - 0.5) * r!}
                cy={py}
                rx={10 + ph * 50}
                ry={(10 + ph * 50) * 0.25}
                fill="none"
                stroke="#D8E0EA"
                strokeWidth="3"
                opacity={1 - ph}
              />
            );
          })}
        </g>
      ))}
      {children}
      {front}
    </g>
  );
}

/** A white plastic chair, the kind at every Addis meeting. */
export function Chair({ x, y, color = '#E9E6DF' }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <Cube x={x - 80} y={y - 300} w={160} h={160} d={60} color={color} r={20} />
      <Cube x={x - 90} y={y - 150} w={180} h={30} d={120} color={color} r={8} />
      <rect x={x - 80} y={y - 120} width={14} height={120} fill={shade(color, -0.2)} />
      <rect x={x + 66} y={y - 120} width={14} height={120} fill={shade(color, -0.2)} />
    </g>
  );
}

/** The collector's paper ekub notebook (ደብተር). */
export function Notebook({ open = false, wet = 0 }: { open?: boolean; wet?: number }) {
  const c = shade('#2B5DA8', -wet * 0.3);
  return (
    <g>
      {open ? (
        <g>
          <rect x={-90} y={-60} width={180} height={120} rx={6} fill={c} />
          <rect x={-84} y={-56} width={84} height={112} fill="#F4F1E8" />
          <rect x={0} y={-56} width={84} height={112} fill="#F4F1E8" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={`M${-76} ${-40 + i * 20}h66M8 ${-40 + i * 20}h66`}
              stroke="#8D9BB0"
              strokeWidth="3"
            />
          ))}
        </g>
      ) : (
        <g>
          <rect x={-60} y={-80} width={120} height={160} rx={8} fill={c} />
          <rect x={-60} y={-80} width={14} height={160} fill={shade(c, -0.3)} />
          <rect x={-30} y={-40} width={76} height={36} rx={4} fill="#F4F1E8" />
          <text x={8} y={-14} textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="22" fill={INK}>
            እቁብ
          </text>
        </g>
      )}
      {wet > 0 && (
        <rect x={-62} y={-82} width={124} height={164} rx={8} fill="#2E4058" opacity={wet * 0.35} />
      )}
    </g>
  );
}

/** A handbag, open, for rummaging in. */
export function Handbag({ x, y, color = '#6B3A2A' }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <path
        d={`M${x - 50} ${y - 110}Q${x} ${y - 190} ${x + 50} ${y - 110}`}
        stroke={shade(color, -0.3)}
        strokeWidth="12"
        fill="none"
      />
      <Cube x={x - 80} y={y - 120} w={160} h={120} d={60} color={color} r={16} />
      <rect x={x - 20} y={y - 90} width={40} height={20} rx={6} fill="#C9A85A" />
    </g>
  );
}

/** A splash of water, `p` 0–1 through its life. */
export function Splash({ x, y, p }: { x: number; y: number; p: number }) {
  if (p <= 0 || p >= 1) return null;
  return (
    <g transform={`translate(${x} ${y})`} opacity={1 - p}>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (-Math.PI * (i + 0.5)) / 14;
        const d = 40 + p * 260 * (0.6 + rand(i) * 0.6);
        const g = p * p * 300;
        return (
          <circle
            key={i}
            cx={Math.cos(a) * d}
            cy={Math.sin(a) * d * 0.9 + g}
            r={10 + rand(i + 4) * 10}
            fill="#C9D8EA"
          />
        );
      })}
      <ellipse
        cx={0}
        cy={0}
        rx={60 + p * 220}
        ry={(60 + p * 220) * 0.22}
        fill="none"
        stroke="#DCE6F2"
        strokeWidth="8"
      />
    </g>
  );
}

/** An umbrella, held from its handle at (0, 0). */
export function Umbrella({ open = 1, color = '#2A2D33' }: { open?: number; color?: string }) {
  const w = 40 + open * 200;
  return (
    <g>
      <path d="M0 0V-260" stroke="#2A2420" strokeWidth="8" />
      <path d="M0 0q0 30 -24 30" stroke="#2A2420" strokeWidth="8" fill="none" />
      <path
        d={`M${-w} -240Q0 ${-260 - open * 120} ${w} -240Q${w * 0.5} -270 0 -240Q${-w * 0.5} -270 ${-w} -240Z`}
        fill={color}
      />
    </g>
  );
}

// ------------------------------------------------------------------ the call

/** A street at night in the rain: wet road with reflections, a street light, a kiosk. */
export function NightStreet({ t, children }: { t: number; children?: ReactNode }) {
  return (
    <g>
      <defs>
        <linearGradient id="ns-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141A26" />
          <stop offset="1" stopColor="#2A3446" />
        </linearGradient>
        <radialGradient id="ns-lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFE2A0" stopOpacity="0.5" />
          <stop offset="1" stopColor="#FFE2A0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ns-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2A2E36" />
          <stop offset="1" stopColor="#1A1D22" />
        </linearGradient>
      </defs>
      <rect x="-500" y="-500" width="2080" height="2920" fill="url(#ns-sky)" />
      {[
        [-40, 520, 260],
        [230, 380, 240],
        [480, 600, 220],
        [700, 300, 280],
      ].map(([x, y, w], i) => (
        <g key={i}>
          <rect
            x={x}
            y={y}
            width={w}
            height={1300 - y!}
            fill={['#232A38', '#1E2430', '#262E3C', '#1C222E'][i]}
          />
          {Array.from({ length: 12 }, (_, k) => (
            <rect
              key={k}
              x={x! + 24 + (k % 3) * (w! / 3.4)}
              y={y! + 40 + Math.floor(k / 3) * 110}
              width={40}
              height={56}
              fill="#E8B860"
              opacity={rand(i * 20 + k) > 0.6 ? 0.75 : 0.08}
            />
          ))}
        </g>
      ))}
      {/* Kiosk with a lit sign. */}
      <Cube x={720} y={980} w={330} h={320} d={60} color="#3A4A5A" r={4}>
        <rect x={740} y={1000} width={290} height={70} rx={6} fill="#C2452D" />
        <text x={885} y={1048} textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="40" fill="#FFF">
          ሱቅ
        </text>
        <rect x={740} y={1090} width={290} height={190} fill="#E8C070" opacity="0.5" />
      </Cube>
      {/* Street light. */}
      <rect x="160" y="420" width="16" height="900" fill="#2A2E36" />
      <path d="M168 430q60 -40 140 -10" stroke="#2A2E36" strokeWidth="12" fill="none" />
      <rect x="276" y="418" width="70" height="20" rx="8" fill="#FFE9B0" />
      <ellipse cx="310" cy="900" rx="420" ry="700" fill="url(#ns-lamp)" />
      {/* Wet road with long reflections. */}
      <rect x="-500" y="1300" width="2080" height="1100" fill="url(#ns-road)" />
      <rect x="296" y="1310" width="30" height="500" fill="#FFE9B0" opacity="0.18" />
      <rect x="860" y="1310" width="60" height="400" fill="#C2452D" opacity="0.16" />
      {Array.from({ length: 10 }, (_, i) => {
        const ph = (t * 1.6 + rand(i) * 4) % 1;
        return (
          <ellipse
            key={i}
            cx={rand(i + 30) * 1080}
            cy={1360 + rand(i + 60) * 520}
            rx={8 + ph * 40}
            ry={(8 + ph * 40) * 0.25}
            fill="none"
            stroke="#8EA0B8"
            strokeWidth="2.5"
            opacity={(1 - ph) * 0.8}
          />
        );
      })}
      {children}
    </g>
  );
}

/** Zenebu's sitting room at night: a sofa, a TV glow, a coffee table with a jebena. */
export function SittingRoom({ children }: { children?: ReactNode }) {
  return (
    <g>
      <rect x="-500" y="-500" width="2080" height="2920" fill="#3E3442" />
      <rect x="-500" y="1300" width="2080" height="1100" fill="#4A3A30" />
      <rect x="0" y="1290" width="1080" height="20" fill="#2E2420" />
      <rect x="640" y="380" width="300" height="400" fill="#2A2430" />
      <rect x="660" y="400" width="260" height="360" fill="#6A5A9E" opacity="0.35" />
      <ellipse cx="540" cy="900" rx="560" ry="560" fill="#8A7AC0" opacity="0.12" />
      <Cube x={100} y={1040} w={760} h={180} d={120} color="#7A2E3E" r={26} />
      <Cube x={60} y={960} w={80} h={300} d={120} color="#6A2635" r={22} />
      <Cube x={820} y={960} w={80} h={300} d={120} color="#6A2635" r={22} />
      {children}
      <Cube x={300} y={1420} w={480} h={60} d={140} color="#5A3E2A" r={8} />
      {/* Jebena. */}
      <g transform="translate(600 1420)">
        <ellipse cx="0" cy="-40" rx="44" ry="44" fill="#2A1E18" />
        <rect x="-10" y="-120" width="20" height="60" fill="#2A1E18" />
        <path d="M40 -50l40 -30" stroke="#2A1E18" strokeWidth="12" />
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ sunny Addis

/** A sunny Addis street with a café terrace and a jacaranda in bloom. */
export function CafeStreet({ t, children, front }: { t: number; children?: ReactNode; front?: ReactNode }) {
  return (
    <g>
      <defs>
        <linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#58A8E8" />
          <stop offset="1" stopColor="#FFE4B8" />
        </linearGradient>
        <linearGradient id="cs-walk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D8CBB4" />
          <stop offset="1" stopColor="#BFAF94" />
        </linearGradient>
        <radialGradient id="cs-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF6D8" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="#FFE08A" stopOpacity="0.5" />
          <stop offset="1" stopColor="#FFE08A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-500" y="-500" width="2080" height="2920" fill="url(#cs-sky)" />
      <circle cx="880" cy="220" r="380" fill="url(#cs-sun)" />
      {/* Distant towers and a crane: the growing city. */}
      {[
        [40, 420, 120],
        [190, 300, 100],
        [320, 480, 140],
        [520, 360, 110],
        [660, 440, 150],
      ].map(([x, y, w], i) => (
        <g key={i} opacity="0.5">
          <rect x={x} y={y} width={w} height={800 - y!} fill="#A9BCD0" />
          {Array.from({ length: 8 }, (_, k) => (
            <rect key={k} x={x! + 14} y={y! + 20 + k * 46} width={w! - 28} height={16} fill="#DCE8F2" />
          ))}
        </g>
      ))}
      <path
        d="M800 140V700M800 160H1040M1000 160V260"
        stroke="#E0A030"
        strokeWidth="10"
        opacity="0.6"
        fill="none"
      />
      {/* Café front: yellow wall, awning stripes, sign. */}
      <Cube x={-20} y={560} w={760} h={600} d={70} color="#F3C64B" r={2}>
        <rect x={40} y={760} width={300} height={400} fill="#3A3F48" />
        <rect x={56} y={776} width={268} height={384} fill="#7FA6C4" opacity="0.6" />
        <rect x={400} y={760} width={300} height={260} fill="#7FA6C4" opacity="0.7" />
        <rect x={20} y={600} width={700} height={100} rx={10} fill="#8A3B1F" />
        <text
          x={370}
          y={672}
          textAnchor="middle"
          fontFamily={AM}
          fontWeight="700"
          fontSize="62"
          fill="#FFE8B0"
        >
          ሰላም ካፌ
        </text>
      </Cube>
      <g>
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${-20 + i * 80} 720h80l-10 70h-80z`} fill={i % 2 ? '#FFFFFF' : '#1E8A4C'} />
        ))}
        <path d="M-20 790h800" stroke="#16683A" strokeWidth="6" />
      </g>
      {/* Jacaranda. */}
      <g>
        <path
          d="M900 1180L890 760Q880 640 820 560M890 820Q940 700 1010 640"
          stroke="#6B4E3A"
          strokeWidth="26"
          fill="none"
          strokeLinecap="round"
        />
        {Array.from({ length: 26 }, (_, i) => (
          <circle
            key={i}
            cx={760 + rand(i) * 330 + Math.sin(t * 1.5 + i) * 4}
            cy={420 + rand(i + 50) * 300}
            r={50 + rand(i + 9) * 40}
            fill={['#9B6BD0', '#B48AE0', '#8758C0'][i % 3]}
            opacity="0.92"
          />
        ))}
      </g>
      {/* Pavement and a road edge with a passing taxi stripe. */}
      <rect x="-500" y="1150" width="2080" height="1300" fill="url(#cs-walk)" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={`M${i * 160 - 60} 1150L${i * 160 - 220} 1920`}
          stroke="#A89878"
          strokeWidth="3"
          opacity="0.5"
        />
      ))}
      {/* Falling jacaranda petals. */}
      {Array.from({ length: 16 }, (_, i) => {
        const y = ((t * 70 + rand(i) * 1600) % 1600) + 300;
        const x = 700 + rand(i + 3) * 380 + Math.sin(t * 2 + i) * 40 - (y - 300) * 0.2;
        return (
          <ellipse
            key={`pt${i}`}
            cx={x}
            cy={y}
            rx={9}
            ry={5}
            fill="#B48AE0"
            transform={`rotate(${t * 90 + i * 40} ${x} ${y})`}
          />
        );
      })}
      {children}
      {front}
    </g>
  );
}

/** A café table with two macchiatos. */
export function CafeTable({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 10} y={y - 260} width={20} height={260} fill="#3A3A3A" />
      <ellipse cx={x} cy={y} rx={90} ry={16} fill="#2A2A2A" />
      <Cube x={x - 170} y={y - 300} w={340} h={40} d={120} color="#EDE7DA" r={10} />
      {[-60, 50].map((dx) => (
        <g key={dx}>
          <path d={`M${x + dx - 22} ${y - 360}h44l-6 58h-32z`} fill="#FFFFFF" opacity="0.9" />
          <rect x={x + dx - 20} y={y - 356} width={40} height={20} fill="#C89A6A" />
          <rect x={x + dx - 20} y={y - 336} width={40} height={30} fill="#7A4A2A" opacity="0.8" />
        </g>
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ draw day

/** A sunny compound with string lights: the ekub group gathers for the draw. */
export function Yard({ t, children }: { t: number; children?: ReactNode }) {
  return (
    <g>
      <defs>
        <linearGradient id="yd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF9F5A" />
          <stop offset="0.6" stopColor="#FFD49A" />
          <stop offset="1" stopColor="#FFE9C4" />
        </linearGradient>
      </defs>
      <rect x="-500" y="-500" width="2080" height="2920" fill="url(#yd-sky)" />
      <circle cx="200" cy="520" r="160" fill="#FFF2C8" opacity="0.7" />
      <Cube x={-20} y={700} w={1120} h={480} d={40} color="#E9D9BE" r={2}>
        <rect x={680} y={860} width={200} height={320} fill="#1E8A4C" />
        <rect x={120} y={880} width={260} height={180} fill="#1E8A4C" />
        <path d="M250 880V1060M120 970H380" stroke="#16683A" strokeWidth="10" />
      </Cube>
      <path d="M-40 660L1120 660L1120 710L-40 710Z" fill="#B8BDC2" />
      {/* Bougainvillea over the wall. */}
      {Array.from({ length: 18 }, (_, i) => (
        <circle
          key={i}
          cx={rand(i) * 1080}
          cy={700 + rand(i + 5) * 60}
          r={30 + rand(i + 2) * 30}
          fill={i % 2 ? '#E0447A' : '#C93468'}
          opacity="0.9"
        />
      ))}
      {/* String lights. */}
      <path d="M0 360Q540 520 1080 360" stroke="#3A2A20" strokeWidth="3" fill="none" />
      {Array.from({ length: 16 }, (_, i) => {
        const x = i * 72 + 10;
        const y = 360 + Math.sin((x / 1080) * Math.PI) * 120;
        return (
          <circle
            key={i}
            cx={x}
            cy={y + 14}
            r={11}
            fill={['#FFC72C', '#E0344B', '#2BD47A'][i % 3]}
            opacity={0.7 + 0.3 * Math.sin(t * 6 + i)}
          />
        );
      })}
      <rect x="-500" y="1180" width="2080" height="1300" fill="#CDB890" />
      {Array.from({ length: 30 }, (_, i) => (
        <ellipse
          key={i}
          cx={rand(i + 70) * 1080}
          cy={1200 + rand(i + 80) * 700}
          rx={20}
          ry={6}
          fill="#B9A47C"
          opacity="0.6"
        />
      ))}
      {children}
    </g>
  );
}

// ------------------------------------------------------------------ phone screens (300 × 600)

/** Somebody calling: the caller's name over a dark screen. */
export function IncomingCall({ name, t }: { name: string; t: number }) {
  return (
    <g>
      <rect width="300" height="600" fill="#1D2733" />
      <text x="150" y="120" textAnchor="middle" fontFamily={AM} fontSize="22" fill="#B9C4D0">
        ገቢ ጥሪ
      </text>
      <circle cx="150" cy="230" r={64 + Math.sin(t * 12) * 6} fill="#169A57" opacity="0.4" />
      <circle cx="150" cy="230" r="60" fill="#169A57" />
      <text x="150" y="252" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="56" fill="#FFF">
        {name.slice(0, 1)}
      </text>
      <text x="150" y="340" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="34" fill="#FFF">
        {name}
      </text>
      <circle cx="80" cy="500" r="36" fill="#E0344B" />
      <circle cx="220" cy="500" r="36" fill="#2BD47A" />
    </g>
  );
}

/** Abebe calling Zenebu: ringing, then "switched off". */
export function Calling({ off, t }: { off: boolean; t: number }) {
  return (
    <g>
      <rect width="300" height="600" fill={off ? '#2A1215' : '#1D2733'} />
      <circle cx="150" cy="190" r="64" fill="#B8456E" />
      <text x="150" y="212" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="54" fill="#FFFFFF">
        ዘ
      </text>
      <text x="150" y="304" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="30" fill="#FFFFFF">
        እትዬ ዘነቡ
      </text>
      <text
        x="150"
        y="346"
        textAnchor="middle"
        fontFamily={AM}
        fontSize="22"
        fill={off ? '#FF8A8A' : '#B9C4D0'}
      >
        {off ? 'ስልኩ ዝግ ነው' : `እየደወለ ነው${'.'.repeat(1 + (Math.floor(t * 3) % 3))}`}
      </text>
      <circle cx="150" cy="500" r="40" fill="#E0344B" />
      <path d="M128 504q22-18 44 0" stroke="#FFFFFF" strokeWidth="9" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** The Digital Ekub notification that wakes the dark phone. */
export function Notification({ t }: { t: number }) {
  const k = Math.min(1, t * 3);
  return (
    <g>
      <rect width="300" height="600" fill="#08090B" />
      <text
        x="150"
        y="140"
        textAnchor="middle"
        fontFamily={WIDE}
        fontWeight="700"
        fontSize="56"
        fill="#FFFFFF"
        opacity="0.85"
      >
        9:41
      </text>
      <g transform={`translate(0 ${(1 - k) * -60})`} opacity={k}>
        <rect x="14" y="200" width="272" height="96" rx="20" fill="#2A2D33" />
        <g transform="translate(26 214)">
          <svg width="40" height="40" viewBox="0 0 1024 1024">
            <Mark size={1024} turn={t} />
          </svg>
        </g>
        <text x="78" y="236" fontFamily={WIDE} fontWeight="700" fontSize="17" fill="#FFFFFF">
          Digital Ekub
        </text>
        <text x="28" y="276" fontFamily={AM} fontSize="18" fill="#D8DCE2">
          እቁብህ በስልክህ። ተቀላቀል!
        </text>
      </g>
    </g>
  );
}

/** Pay this month: a big gold button that turns into a green tick. */
export function PayScreen({ paid, f }: { paid: number; f: number }) {
  const months = ['መስከረም', 'ጥቅምት', 'ኅዳር'];
  return (
    <g>
      <rect width="300" height="600" fill="#F1F2F4" />
      <g transform="translate(20 40)">
        <svg width="34" height="34" viewBox="0 0 1024 1024">
          <Mark size={1024} turn={f / 40} />
        </svg>
      </g>
      <text x="64" y="66" fontFamily={WIDE} fontWeight="800" fontSize="17" fill={INK}>
        Digital Ekub
      </text>
      <text x="20" y="122" fontFamily={AM} fontWeight="700" fontSize="26" fill={INK}>
        የዚህ ወር ክፍያ
      </text>
      <rect x="20" y="140" width="260" height="150" rx="22" fill="#FFFFFF" />
      <text x="150" y="214" textAnchor="middle" fontFamily={WIDE} fontWeight="800" fontSize="46" fill={INK}>
        1,000
      </text>
      <text x="150" y="252" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="20" fill="#6B707A">
        ብር • ኅዳር
      </text>
      <rect x="20" y="310" width="260" height="70" rx="35" fill={paid ? '#169A57' : '#FFC72C'} />
      <text
        x="150"
        y="354"
        textAnchor="middle"
        fontFamily={AM}
        fontWeight="700"
        fontSize="24"
        fill={paid ? '#FFF' : INK}
      >
        {paid ? 'ተከፍሏል ✓' : 'አሁን ክፈል'}
      </text>
      {months.map((mo, i) => {
        const on = i < 2 || paid > 0;
        return (
          <g key={mo} transform={`translate(20 ${404 + i * 60})`}>
            <rect width="260" height="50" rx="14" fill="#FFFFFF" />
            <text x="18" y="33" fontFamily={AM} fontWeight="700" fontSize="18" fill={INK}>
              {mo}
            </text>
            <circle cx="232" cy="25" r="15" fill={on ? '#169A57' : '#E3E5E9'} />
            {on && (
              <path d="M224 25l6 6 10-11" stroke="#FFF" strokeWidth="4" fill="none" strokeLinecap="round" />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** The live draw in the app: a name reel, "LIVE", and the members watching. */
export function DrawScreen({ pos, done, f }: { pos: number; done: boolean; f: number }) {
  const names = ['ሰላም', 'ቀበደ', 'ትግስት', 'ዳዊት', 'ሊያ', 'አበበ'];
  const rowH = 90;
  return (
    <g>
      <rect width="300" height="600" fill="#16181D" />
      <g transform="translate(18 40)">
        <rect width="120" height="38" rx="19" fill="#E0344B" />
        <circle cx="22" cy="19" r="7" fill="#FFF" opacity={0.5 + 0.5 * Math.sin(f / 3)} />
        <text x="38" y="27" fontFamily={AM} fontWeight="700" fontSize="19" fill="#FFF">
          ቀጥታ እጣ
        </text>
      </g>
      <text x="282" y="66" textAnchor="end" fontFamily={WIDE} fontWeight="700" fontSize="15" fill="#9AA0AA">
        6 አባላት
      </text>
      <rect x="18" y="150" width="264" height="300" rx="24" fill={done ? '#FFC72C' : '#0B0C0F'} />
      <clipPath id="draw-reel">
        <rect x="18" y="150" width="264" height="300" rx="24" />
      </clipPath>
      <g clipPath="url(#draw-reel)">
        {Array.from({ length: 7 }, (_, k) => {
          const i = Math.floor(pos) - 3 + k;
          const name = names[((i % 6) + 6) % 6];
          const yy = (i - pos) * rowH;
          const centre = Math.abs(yy) < rowH / 2;
          return (
            <text
              key={k}
              x={150}
              y={300 + yy + 22}
              textAnchor="middle"
              fontFamily={AM}
              fontWeight="700"
              fontSize={centre ? 62 : 44}
              fill={done ? INK : centre ? '#FFFFFF' : '#5C6270'}
              opacity={1 - Math.min(0.85, Math.abs(yy) / 200)}
            >
              {name}
            </text>
          );
        })}
      </g>
      <path d="M18 255H40M260 255H282M18 345H40M260 345H282" stroke="#FFC72C" strokeWidth="6" />
      <text x="150" y="500" textAnchor="middle" fontFamily={AM} fontSize="18" fill="#9AA0AA">
        {done ? 'እንኳን ደስ አለህ!' : 'ሁሉም አባላት እያዩ ነው'}
      </text>
      <text
        x="150"
        y="540"
        textAnchor="middle"
        fontFamily={WIDE}
        fontWeight="800"
        fontSize="26"
        fill={done ? '#FFC72C' : '#FFFFFF'}
      >
        6,000 ብር
      </text>
    </g>
  );
}

/** A trust card: months paid on time, five stars filling. */
export function TrustCard({ filled, f }: { filled: number; f: number }) {
  return (
    <g>
      <Cube x={-300} y={-170} w={600} h={340} d={40} color="#FFFFFF" r={36} />
      <text x={-250} y={-96} fontFamily={AM} fontWeight="700" fontSize="44" fill={INK}>
        ታማኝነት
      </text>
      <text x={250} y={-96} textAnchor="end" fontFamily={WIDE} fontWeight="800" fontSize="40" fill="#169A57">
        {Math.min(5, Math.floor(filled))}.0
      </text>
      {[0, 1, 2, 3, 4].map((i) => {
        const on = filled > i;
        const since = filled - i;
        const pop = on ? 1 + 0.5 * Math.exp(-since * 5) : 1;
        return (
          <g key={i} transform={`translate(${(i - 2) * 112} 10) scale(${pop})`}>
            <path
              d="M0 -46L13 -15L46 -13L20 8L29 41L0 22L-29 41L-20 8L-46 -13L-13 -15Z"
              fill={on ? 'url(#gold)' : '#E3E5E9'}
              stroke={on ? '#B07A00' : '#C9CDD3'}
              strokeWidth="5"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
      {['መስ', 'ጥቅ', 'ኅዳ', 'ታኅ', 'ጥር'].map((mo, i) => (
        <g key={mo} transform={`translate(${-240 + i * 120} 110)`} opacity={filled > i ? 1 : 0.35}>
          <rect x={-46} y={-24} width={92} height={44} rx={22} fill={filled > i ? '#DFF3E6' : '#F1F2F4'} />
          <text
            x={0}
            y={7}
            textAnchor="middle"
            fontFamily={AM}
            fontWeight="700"
            fontSize="22"
            fill={filled > i ? '#17663A' : '#6B707A'}
          >
            {mo} ✓
          </text>
        </g>
      ))}
      <circle cx={260} cy={-150} r={6 + Math.sin(f / 4) * 2} fill="#FFC72C" />
    </g>
  );
}

/** Light leaks and soft bokeh for the warm AFTER look (screen space). */
export function WarmLight({ f }: { f: number }) {
  return (
    <g style={{ mixBlendMode: 'screen' }}>
      <defs>
        <radialGradient id="leak" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFB347" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FF7A2F" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bokeh" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFE9B0" stopOpacity="0.5" />
          <stop offset="0.8" stopColor="#FFE9B0" stopOpacity="0.3" />
          <stop offset="1" stopColor="#FFE9B0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx={1000 + Math.sin(f / 40) * 80}
        cy={200 + Math.cos(f / 50) * 60}
        rx={520}
        ry={420}
        fill="url(#leak)"
      />
      <ellipse
        cx={-60}
        cy={1500 + Math.sin(f / 33) * 120}
        rx={360}
        ry={500}
        fill="url(#leak)"
        opacity="0.5"
      />
      {Array.from({ length: 9 }, (_, i) => (
        <circle
          key={i}
          cx={((rand(i) * 1080 + f * (0.6 + rand(i + 1))) % 1180) - 50}
          cy={rand(i + 20) * 1100 + Math.sin(f / 30 + i) * 30}
          r={30 + rand(i + 40) * 50}
          fill="url(#bokeh)"
          opacity={0.35 + 0.25 * Math.sin(f / 20 + i)}
        />
      ))}
    </g>
  );
}

/** Rain in front of everything (screen space), with a few close, blurry drops. */
export function RainLayer({ f, amount = 1, slow = 1 }: { f: number; amount?: number; slow?: number }) {
  const n = Math.round(90 * amount);
  const t = f * slow;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const depth = 0.4 + rand(i + 7) * 0.6;
        const speed = 70 * depth;
        const len = 40 + 70 * depth;
        const x = ((rand(i) * 1240 + t * 9 * depth) % 1240) - 80;
        const y = ((rand(i + 3) * 2100 + t * speed) % 2100) - 120;
        return (
          <path
            key={i}
            d={`M${x} ${y}l${-len * 0.18} ${len}`}
            stroke="#D6E2F0"
            strokeWidth={1.5 + depth * 2.5}
            opacity={0.18 + depth * 0.35}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}
