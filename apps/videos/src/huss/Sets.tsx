import type { ReactNode } from 'react';
import { Mark } from '../kit/Cards';
import { Cube, Cylinder, shade } from './Block';

/** Amharic is drawn in a system Ethiopic face; Latin in the app's own type. */
export const AM = 'Ebrima, Nyala, "Noto Sans Ethiopic", sans-serif';
export const WIDE = '"Archivo Wide", Archivo, system-ui, sans-serif';
const INK = '#17181C';

// ------------------------------------------------------------------ home

/** Abebe's room: a warm wall with a woven pattern, a window, the bed, a wooden floor. */
export function Bedroom({
  lift = 0,
  under,
  children,
}: {
  lift?: number;
  under?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <g>
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F0D9B2" />
          <stop offset="1" stopColor="#D9B887" />
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8C5A34" />
          <stop offset="1" stopColor="#6B4126" />
        </linearGradient>
        <pattern id="weave" width="90" height="90" patternUnits="userSpaceOnUse">
          <path d="M45 18l12 27-12 27-12-27z" fill="#C79F68" opacity="0.35" />
          <circle cx="45" cy="45" r="4" fill="#B5864D" opacity="0.4" />
        </pattern>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7FC1EE" />
          <stop offset="1" stopColor="#D8EEFA" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1300" fill="url(#wall)" />
      <rect width="1080" height="1300" fill="url(#weave)" />
      <rect y="1300" width="1080" height="620" fill="url(#floor)" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <path
          key={i}
          d={`M0 ${1360 + i * 90 + i * i * 6}H1080`}
          stroke="#5A361F"
          strokeWidth="3"
          opacity="0.5"
        />
      ))}
      <rect y="1282" width="1080" height="26" fill="#6E4A2E" />
      {/* Window with Addis outside. */}
      <g>
        <rect x="610" y="300" width="360" height="440" rx="10" fill="#F7F4EE" />
        <rect x="632" y="322" width="316" height="396" fill="url(#sky)" />
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={640 + i * 80}
            y={560 - (i % 2) * 70}
            width={70}
            height={160 + (i % 2) * 70}
            fill={['#9DB4C9', '#B8C7D6', '#8FA7BD', '#A9BCCF'][i]}
          />
        ))}
        <path d="M790 322V718M632 520H948" stroke="#F7F4EE" strokeWidth="12" />
        {/* Curtains with a tilet border. */}
        <path d="M590 280H690Q660 520 700 780H590Z" fill="#C2452D" />
        <path d="M990 280H890Q920 520 880 780H990Z" fill="#C2452D" />
        <path d="M690 280Q660 520 700 780" stroke="#F2C230" strokeWidth="10" fill="none" />
        <path d="M890 280Q920 520 880 780" stroke="#F2C230" strokeWidth="10" fill="none" />
        <rect x="570" y="266" width="440" height="20" rx="8" fill="#6E4A2E" />
      </g>
      {/* A calendar on the wall. */}
      <g transform="rotate(-3 220 470)">
        <rect x="120" y="360" width="210" height="250" rx="8" fill="#FFFFFF" />
        <rect x="120" y="360" width="210" height="64" rx="8" fill="#C2452D" />
        <text x="225" y="404" textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="34" fill="#FFF">
          መስከረም
        </text>
        {Array.from({ length: 20 }, (_, i) => (
          <rect
            key={i}
            x={136 + (i % 5) * 38}
            y={440 + Math.floor(i / 5) * 40}
            width="28"
            height="28"
            rx="4"
            fill="#EDE6DA"
          />
        ))}
      </g>
      <Bed lift={lift} under={under} />
      {children}
    </g>
  );
}

function Bed({ lift, under }: { lift: number; under?: ReactNode }) {
  return (
    <g>
      <Cube x={470} y={1170} w={560} h={190} d={230} color="#7A4B2A" r={8} />
      <Cube x={470} y={1090} w={70} h={280} d={230} color="#6A3F22" r={6} />
      {under}
      {/* The mattress lifts at its front-left corner. */}
      <g transform={`rotate(${-lift * 9} 1030 1170)`}>
        <Cube x={480} y={1104} w={540} h={72} d={220} color="#EEF3F8" r={14}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <rect key={i} x={494 + i * 58} y={1110} width={22} height={60} fill="#9DB8D8" opacity="0.55" />
          ))}
        </Cube>
        <Cube x={880} y={1062} w={120} h={44} d={150} color="#FFFFFF" r={18} />
      </g>
    </g>
  );
}

/** A tin for savings, with a plain label. */
export function Tin({
  x,
  y,
  open = false,
  scale = 1,
}: {
  x: number;
  y: number;
  open?: boolean;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <Cylinder cx={0} by={0} rx={46} h={104} color="#D9A227" band="#1F5FA8" open={open} />
      <text x={-2} y={-42} textAnchor="middle" fontFamily={AM} fontWeight="700" fontSize="24" fill="#FFF">
        ቁጠባ
      </text>
    </g>
  );
}

/** A small fan of birr notes. */
export function Notes({ count = 3, spread = 1 }: { count?: number; spread?: number }) {
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`rotate(${(i - (count - 1) / 2) * 14 * spread}) translate(-34 -70)`}>
          <rect width="68" height="120" rx="6" fill="#6FAF6A" stroke="#3E7A3A" strokeWidth="3" />
          <rect
            x="10"
            y="12"
            width="48"
            height="96"
            rx="4"
            fill="none"
            stroke="#3E7A3A"
            strokeWidth="2"
            opacity="0.6"
          />
          <circle cx="34" cy="60" r="14" fill="#A8D2A2" />
          <text
            x="34"
            y="104"
            textAnchor="middle"
            fontFamily={WIDE}
            fontWeight="800"
            fontSize="18"
            fill="#2D5A2A"
          >
            100
          </text>
        </g>
      ))}
    </g>
  );
}

/** Brand-new sneakers, held up. */
export function NewShoes() {
  return (
    <g transform="translate(-60 -40)">
      <Cube x={0} y={0} w={120} h={50} d={60} color="#FF5A4E" r={14} />
      <rect x={0} y={38} width={120} height={12} rx={4} fill="#FFFFFF" />
      <path d="M20 10L60 30" stroke="#FFFFFF" strokeWidth="6" />
    </g>
  );
}

/** A little moth, flying out of an empty tin. */
export function Moth({ x, y, flap }: { x: number; y: number; flap: number }) {
  const w = 0.4 + 0.6 * Math.abs(Math.sin(flap));
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={-16} cy={0} rx={22 * w} ry={14} fill="#B9B2A6" />
      <ellipse cx={16} cy={0} rx={22 * w} ry={14} fill="#B9B2A6" />
      <ellipse cx={0} cy={0} rx={7} ry={16} fill="#6E665A" />
    </g>
  );
}

// ------------------------------------------------------------------ street

/** An Addis street: sky, buildings with balconies and Amharic shop signs, eucalyptus, the road. */
export function Street({ children, taxi }: { children?: ReactNode; taxi?: ReactNode }) {
  return (
    <g>
      <defs>
        <linearGradient id="street-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5FAEE6" />
          <stop offset="1" stopColor="#CFE8F8" />
        </linearGradient>
        <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5D6168" />
          <stop offset="1" stopColor="#474A50" />
        </linearGradient>
        <linearGradient id="walk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9C5BC" />
          <stop offset="1" stopColor="#A9A49A" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#street-sky)" />
      <Cloud x={180} y={180} s={1.2} />
      <Cloud x={820} y={120} s={0.9} />
      {/* Far blocks, misty. */}
      {(
        [
          [-20, 520, 220],
          [180, 420, 200],
          [370, 560, 180],
          [540, 380, 220],
          [760, 500, 200],
          [930, 440, 200],
        ] as Array<[number, number, number]>
      ).map(([x, y, w], i) => (
        <g key={i} opacity="0.55">
          <Cube
            x={x}
            y={y}
            w={w}
            h={1000 - y}
            d={70}
            color={['#9FB2C6', '#B3C2D2', '#93A8BE'][i % 3]!}
            r={2}
            noSheen
          />
          {Array.from({ length: Math.floor((1000 - y) / 70) }, (_, r) => (
            <rect
              key={r}
              x={x + 20}
              y={y + 24 + r * 70}
              width={w - 40}
              height={26}
              fill="#E4EDF5"
              opacity="0.6"
            />
          ))}
        </g>
      ))}
      {/* Eucalyptus. */}
      <Eucalyptus x={70} y={1050} />
      <Eucalyptus x={1010} y={1060} s={0.85} />
      {/* Near buildings. */}
      <Building
        x={-30}
        y={560}
        w={330}
        color="#EFE6D6"
        floors={6}
        glass="#6FA3C9"
        sign="ፋርማሲ"
        signColor="#1E8A4C"
      />
      <Building
        x={330}
        y={680}
        w={300}
        color="#F3C64B"
        floors={5}
        glass="#5B8DB8"
        sign="ካፌ"
        signColor="#8A3B1F"
      />
      <Building
        x={660}
        y={520}
        w={420}
        color="#DDE6EE"
        floors={7}
        glass="#3F7DB3"
        sign="ሱቅ"
        signColor="#C2452D"
      />
      {/* Power line. */}
      <path d="M0 420Q540 520 1080 400" stroke="#2A2D33" strokeWidth="3" fill="none" />
      <path d="M0 450Q540 560 1080 430" stroke="#2A2D33" strokeWidth="3" fill="none" />
      {/* Road (the taxi drives here, behind the people) and the pavement. */}
      <rect y="1090" width="1080" height="250" fill="url(#road)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={30 + i * 240} y={1205} width={130} height={12} rx={4} fill="#F2F2F2" opacity="0.8" />
      ))}
      {taxi}
      <rect y="1330" width="1080" height="34" fill="#8E8A82" />
      <rect y="1360" width="1080" height="560" fill="url(#walk)" />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={`M${i * 140 - 40} 1364L${i * 140 - 160} 1920`}
          stroke="#9A958B"
          strokeWidth="3"
          opacity="0.6"
        />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M0 ${1440 + i * 120 + i * i * 10}H1080`}
          stroke="#9A958B"
          strokeWidth="3"
          opacity="0.6"
        />
      ))}
      {children}
    </g>
  );
}

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity="0.92">
      <ellipse cx="0" cy="20" rx="120" ry="40" fill="#FFFFFF" />
      <ellipse cx="-40" cy="0" rx="60" ry="46" fill="#FFFFFF" />
      <ellipse cx="40" cy="-10" rx="70" ry="56" fill="#FFFFFF" />
    </g>
  );
}

function Eucalyptus({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-10 0L-6 -560L6 -560L12 0Z" fill="#C9B8A0" />
      <path d="M0 -380L-60 -460M0 -300L70 -390" stroke="#B8A68C" strokeWidth="8" />
      {(
        [
          [-60, -500, 90],
          [50, -560, 100],
          [-10, -640, 110],
          [70, -420, 70],
          [-80, -420, 60],
        ] as Array<[number, number, number]>
      ).map(([cx, cy, r], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={r} ry={r * 0.8} fill={i % 2 ? '#5E8C6A' : '#4E7A5B'} />
      ))}
    </g>
  );
}

function Building({
  x,
  y,
  w,
  color,
  floors,
  glass,
  sign,
  signColor,
}: {
  x: number;
  y: number;
  w: number;
  color: string;
  floors: number;
  glass: string;
  sign: string;
  signColor: string;
}) {
  const h = 1090 - y;
  const fh = (h - 170) / floors;
  return (
    <g>
      <Cube x={x} y={y} w={w} h={h} d={90} color={color} r={2}>
        {Array.from({ length: floors }, (_, f) => (
          <g key={f}>
            {Array.from({ length: Math.floor(w / 100) }, (_, k) => (
              <g key={k}>
                <rect
                  x={x + 26 + k * 100}
                  y={y + 30 + f * fh}
                  width={62}
                  height={fh - 34}
                  rx={3}
                  fill={glass}
                />
                <rect
                  x={x + 26 + k * 100}
                  y={y + 30 + f * fh}
                  width={62}
                  height={(fh - 34) / 2}
                  fill="#FFFFFF"
                  opacity="0.18"
                />
              </g>
            ))}
            {/* A balcony rail. */}
            <rect
              x={x + 10}
              y={y + 24 + (f + 1) * fh - 18}
              width={w - 20}
              height={8}
              fill={shade(color, -0.25)}
            />
          </g>
        ))}
        {/* Ground-floor shop with its sign. */}
        <rect x={x + 18} y={1090 - 150} width={w - 36} height={150} fill="#3A3F48" />
        <rect x={x + 30} y={1090 - 130} width={w - 60} height={130} fill="#5F7C93" opacity="0.7" />
        <rect x={x + 18} y={1090 - 214} width={w - 36} height={60} rx={6} fill={signColor} />
        <text
          x={x + w / 2}
          y={1090 - 170}
          textAnchor="middle"
          fontFamily={AM}
          fontWeight="700"
          fontSize="40"
          fill="#FFFFFF"
        >
          {sign}
        </text>
      </Cube>
    </g>
  );
}

/** Addis's blue-and-white minibus taxi. (x, y) is its front-left at the wheels' bottom. */
export function Taxi({
  x,
  y,
  bounce = 0,
  children,
}: {
  x: number;
  y: number;
  bounce?: number;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y + bounce})`}>
      <ellipse cx={300} cy={6} rx={330} ry={26} fill="url(#shadow)" />
      <Cube x={0} y={-300} w={580} h={250} d={150} color="#FFFFFF" top="#F4F6F8" side="#D9DEE4" r={28}>
        <rect x={0} y={-170} width={580} height={120} rx={20} fill="#1F5FB5" />
        <rect x={0} y={-176} width={580} height={10} fill="#174A8E" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={110 + i * 112} y={-276} width={94} height={88} rx={10} fill="#22313F" />
            <rect x={110 + i * 112} y={-276} width={94} height={30} rx={10} fill="#FFFFFF" opacity="0.15" />
          </g>
        ))}
        <rect x={14} y={-276} width={84} height={88} rx={14} fill="#22313F" />
        <rect x={0} y={-100} width={30} height={24} rx={6} fill="#FFE08A" />
        <rect x={548} y={-100} width={30} height={24} rx={6} fill="#E04A3A" />
      </Cube>
      {/* Roof rack. */}
      <rect x={120} y={-318} width={340} height={14} rx={6} fill="#B9C0C8" />
      {children}
      {[110, 460].map((wx) => (
        <g key={wx}>
          <circle cx={wx} cy={-46} r={50} fill="#1B1D21" />
          <circle cx={wx} cy={-46} r={24} fill="#B9C0C8" />
        </g>
      ))}
    </g>
  );
}

/** A grey cloud with rain, over someone's head. */
export function RainCloud({ x, y, f }: { x: number; y: number; f: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 9 }, (_, i) => {
        const dy = ((f * 22 + i * 47) % 260) + 40;
        return (
          <path
            key={i}
            d={`M${-110 + i * 28} ${dy}l-8 30`}
            stroke="#5FA4E0"
            strokeWidth="6"
            strokeLinecap="round"
          />
        );
      })}
      <ellipse cx="0" cy="10" rx="150" ry="50" fill="#7C8592" />
      <ellipse cx="-50" cy="-20" rx="70" ry="54" fill="#8C95A2" />
      <ellipse cx="50" cy="-30" rx="80" ry="62" fill="#8C95A2" />
    </g>
  );
}

// ------------------------------------------------------------------ phones

/** A phone seen face-on. Content is drawn in a 300 × 600 screen space. */
export function PhoneFace({
  x,
  y,
  scale = 1,
  rotate = 0,
  children,
  dark = false,
}: {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
  children?: ReactNode;
  dark?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <rect x={-172} y={-330} width={344} height={660} rx={46} fill="#101215" />
      <rect x={-168} y={-326} width={336} height={652} rx={42} fill="#2A2D33" />
      <rect x={-156} y={-312} width={312} height={624} rx={34} fill={dark ? '#050607' : '#F1F2F4'} />
      <g transform="translate(-150 -300)">
        <clipPath id="screen">
          <rect width="300" height="600" rx="30" />
        </clipPath>
        <g clipPath="url(#screen)">{children}</g>
      </g>
      <rect x={-40} y={-304} width={80} height={18} rx={9} fill="#101215" />
    </g>
  );
}

/** The phone in a hand, small: for holding up to the ear or looking at. */
export function PhoneSmall({ on = true, children }: { on?: boolean; children?: ReactNode }) {
  return (
    <g transform="translate(-34 -100)">
      <rect width="68" height="130" rx="12" fill="#101215" />
      <rect x="5" y="6" width="58" height="118" rx="8" fill={on ? '#FFC72C' : '#050607'} />
      {children}
    </g>
  );
}

/** The app's home, as in the real app: wordmark, the pot card and a gold Join button. */
export function AppHome({ joined, f }: { joined: number; f: number }) {
  return (
    <g>
      <rect width="300" height="600" fill="#F1F2F4" />
      <rect width="300" height="150" fill="#FFF1C9" />
      <g transform="translate(20 46)">
        <svg width="44" height="44" viewBox="0 0 1024 1024" x="0" y="0">
          <Mark size={1024} turn={f / 40} />
        </svg>
      </g>
      <text x="76" y="78" fontFamily={WIDE} fontWeight="800" fontSize="20" fill={INK}>
        Digital Ekub
      </text>
      <text x="20" y="128" fontFamily={AM} fontWeight="700" fontSize="22" fill={INK}>
        የጓደኞች እቁብ
      </text>
      <rect x="20" y="170" width="260" height="170" rx="22" fill="#FFFFFF" />
      <text x="40" y="214" fontFamily={AM} fontSize="16" fill="#6B707A">
        በየወሩ
      </text>
      <text x="40" y="262" fontFamily={WIDE} fontWeight="800" fontSize="40" fill={INK}>
        1,000
      </text>
      <text x="168" y="262" fontFamily={AM} fontWeight="700" fontSize="20" fill={INK}>
        ብር
      </text>
      {Array.from({ length: 6 }, (_, i) => (
        <circle
          key={i}
          cx={52 + i * 30}
          cy={306}
          r={12}
          fill={
            i < 5
              ? ['#FFC72C', '#9DD2B0', '#F3A5A5', '#A9C6EE', '#D7B4F0'][i]
              : joined
                ? '#169A57'
                : '#E3E5E9'
          }
          stroke="#FFFFFF"
          strokeWidth="3"
        />
      ))}
      <rect x="20" y="370" width="260" height="70" rx="35" fill={joined ? '#169A57' : '#FFC72C'} />
      <text
        x="150"
        y="414"
        textAnchor="middle"
        fontFamily={AM}
        fontWeight="700"
        fontSize="24"
        fill={joined ? '#FFFFFF' : INK}
      >
        {joined ? 'ተቀላቅለሃል ✓' : 'ተቀላቀል'}
      </text>
      <text x="150" y="480" textAnchor="middle" fontFamily={AM} fontSize="16" fill="#6B707A">
        6 አባላት • ቀጥታ እጣ
      </text>
    </g>
  );
}

/** Months paid, each ticking on its beat. */
export function AppPayments({ paid }: { paid: number }) {
  const months = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ'];
  return (
    <g>
      <rect width="300" height="600" fill="#F1F2F4" />
      <text x="24" y="80" fontFamily={AM} fontWeight="700" fontSize="28" fill={INK}>
        ክፍያዎቼ
      </text>
      {months.map((mo, i) => {
        const on = paid > i;
        return (
          <g key={mo} transform={`translate(20 ${112 + i * 104})`}>
            <rect width="260" height="88" rx="20" fill="#FFFFFF" />
            <text x="22" y="40" fontFamily={AM} fontWeight="700" fontSize="22" fill={INK}>
              {mo}
            </text>
            <text x="22" y="70" fontFamily={WIDE} fontWeight="700" fontSize="16" fill="#6B707A">
              1,000 ብር
            </text>
            <circle cx="220" cy="44" r="24" fill={on ? '#169A57' : '#E3E5E9'} />
            {on && (
              <path
                d="M208 44l8 9 16-18"
                stroke="#FFFFFF"
                strokeWidth="6"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A call that goes nowhere: the other phone is switched off. */
export function AppCalling({ off }: { off: boolean }) {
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
        {off ? 'ስልኩ ዝግ ነው' : 'እየደወለ ነው...'}
      </text>
      <circle cx="150" cy="500" r="40" fill="#E0344B" />
      <path d="M128 504q22-18 44 0" stroke="#FFFFFF" strokeWidth="9" fill="none" strokeLinecap="round" />
    </g>
  );
}

// ------------------------------------------------------------------ draw day

/** A stage with spotlights and a big screen. */
export function Stage({ children, f }: { children?: ReactNode; f: number }) {
  return (
    <g>
      <defs>
        <linearGradient id="stage-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B1440" />
          <stop offset="1" stopColor="#3A1F5C" />
        </linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE9A8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#stage-bg)" />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${180 + i * 360} -20L${180 + i * 360 - 260 + Math.sin(f / 18 + i) * 120} 1500L${180 + i * 360 + 260 + Math.sin(f / 18 + i) * 120} 1500Z`}
          fill="url(#beam)"
          opacity="0.6"
        />
      ))}
      {/* String lights. */}
      {Array.from({ length: 18 }, (_, i) => (
        <circle
          key={i}
          cx={i * 64 + 20}
          cy={120 + Math.sin(i * 0.7) * 24}
          r={9}
          fill={['#FFC72C', '#E0344B', '#169A57'][i % 3]}
          opacity={0.6 + 0.4 * Math.sin(f / 4 + i)}
        />
      ))}
      <rect y="1460" width="1080" height="460" fill="#24183F" />
      <rect y="1460" width="1080" height="18" fill="#FFC72C" opacity="0.7" />
      {children}
    </g>
  );
}

/** The slot reel of members' names; `pos` counts names scrolled (fractional while spinning). */
export function Reel({ x, y, pos, done }: { x: number; y: number; pos: number; done: boolean }) {
  const names = ['ሰላም', 'ዮናስ', 'ሀና', 'ዳዊት', 'ሊያ', 'አበበ'];
  const rowH = 150;
  return (
    <g transform={`translate(${x} ${y})`}>
      <Cube x={-330} y={-270} w={660} h={540} d={80} color="#2A2D33" r={36} />
      <rect x={-300} y={-240} width={600} height={480} rx={26} fill={done ? '#FFC72C' : '#0E1014'} />
      <clipPath id="reel">
        <rect x={-300} y={-240} width={600} height={480} rx={26} />
      </clipPath>
      <g clipPath="url(#reel)">
        {Array.from({ length: 9 }, (_, k) => {
          const i = Math.floor(pos) - 4 + k;
          const name = names[((i % 6) + 6) % 6];
          const yy = (i - pos) * rowH;
          const centre = Math.abs(yy) < rowH / 2;
          return (
            <text
              key={k}
              x={0}
              y={yy + 34}
              textAnchor="middle"
              fontFamily={AM}
              fontWeight="700"
              fontSize={centre ? 110 : 80}
              fill={done ? INK : centre ? '#FFFFFF' : '#5C6270'}
              opacity={1 - Math.min(0.8, Math.abs(yy) / 360)}
            >
              {name}
            </text>
          );
        })}
      </g>
      <path d="M-300 -70H-270M270 -70H300M-300 70H-270M270 70H300" stroke="#FFC72C" strokeWidth="8" />
      <g transform="translate(-280 -330)">
        <rect width="230" height="64" rx="32" fill="#E0344B" />
        <circle cx="38" cy="32" r="11" fill="#FFFFFF" />
        <text x="62" y="44" fontFamily={AM} fontWeight="700" fontSize="32" fill="#FFFFFF">
          ቀጥታ እጣ
        </text>
      </g>
    </g>
  );
}

/** Gold coins raining from the top, turning as they fall. */
export function CoinRain({ f, count = 34 }: { f: number; count?: number }) {
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const x = (i * 131) % 1080;
        const speed = 22 + (i % 5) * 5;
        const y = -120 + f * speed - ((i * 97) % 700);
        if (y < -120 || y > 2000) return null;
        const turn = Math.abs(Math.cos(f / 5 + i));
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${i * 23})`}>
            <ellipse rx={38 * Math.max(0.15, turn)} ry={38} fill="#B07A00" />
            <ellipse rx={33 * Math.max(0.12, turn)} ry={33} fill="url(#gold)" />
          </g>
        );
      })}
    </g>
  );
}

/** Confetti in the flag's and the app's colours. */
export function Confetti({ f, seed = 0 }: { f: number; seed?: number }) {
  return (
    <g>
      {Array.from({ length: 60 }, (_, i) => {
        const k = i + seed;
        const x = ((k * 173) % 1080) + Math.sin(f / 9 + k) * 30;
        const y = -60 + f * (12 + (k % 7) * 2) - ((k * 53) % 500);
        if (y < -60 || y > 1980) return null;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={18}
            height={30}
            rx={3}
            fill={['#169A57', '#FFC72C', '#E0344B', '#3F7DB3', '#FFFFFF'][k % 5]}
            transform={`rotate(${f * 9 + k * 40} ${x + 9} ${y + 15})`}
          />
        );
      })}
    </g>
  );
}

// ------------------------------------------------------------------ shop

/** Abebe's shop: a roller shutter that rises (`open` 0–1) on shelves, a counter and a sign. */
export function Shop({ open, children, front }: { open: number; children?: ReactNode; front?: ReactNode }) {
  const shelves = ['#E0344B', '#FFC72C', '#3F7DB3', '#169A57', '#F08A24', '#7A3C9E'];
  return (
    <g>
      <defs>
        <linearGradient id="shop-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB86B" />
          <stop offset="1" stopColor="#FFE3B0" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#shop-sky)" />
      <g transform="translate(0 220)">
        {/* The building's front. */}
        <Cube x={40} y={260} w={1000} h={1140} d={60} color="#E9DCC6" r={4} />
        {/* The sign. */}
        <Cube x={110} y={300} w={860} h={180} d={40} color="#169A57" r={18}>
          <text
            x={540}
            y={420}
            textAnchor="middle"
            fontFamily={AM}
            fontWeight="700"
            fontSize="96"
            fill="#FFC72C"
          >
            የአበበ ሱቅ
          </text>
        </Cube>
        {Array.from({ length: 14 }, (_, i) => (
          <circle
            key={i}
            cx={130 + i * 63}
            cy={510 + Math.sin(i) * 8}
            r={10}
            fill={i % 2 ? '#FFE08A' : '#FFFFFF'}
          />
        ))}
        {/* Inside. */}
        <rect x={110} y={540} width={860} height={860} fill="#4A3324" />
        {[0, 1, 2, 3].map((r) => (
          <g key={r}>
            <rect x={130} y={640 + r * 170} width={820} height={18} fill="#8C5A34" />
            {Array.from({ length: 9 }, (_, k) => (
              <g key={k}>
                {k % 3 === 1 ? (
                  <Cylinder
                    cx={180 + k * 90}
                    by={640 + r * 170}
                    rx={28}
                    h={86}
                    color={shelves[(k + r) % 6]!}
                  />
                ) : (
                  <Cube
                    x={154 + k * 90}
                    y={640 + r * 170 - 96}
                    w={56}
                    h={96}
                    d={30}
                    color={shelves[(k * 2 + r) % 6]!}
                    r={4}
                  />
                )}
              </g>
            ))}
          </g>
        ))}
        {children}
        {/* Counter in front of whoever stands behind it. */}
        <Cube x={200} y={1240} w={680} h={170} d={90} color="#8C5A34" r={10}>
          <rect x={200} y={1240} width={680} height={24} fill="#B07A4A" />
        </Cube>
        {front}
        {/* The shutter, rolling up. */}
        <g>
          <rect x={110} y={540} width={860} height={860 * (1 - open)} fill="#9AA3AD" />
          {Array.from({ length: Math.ceil((860 * (1 - open)) / 30) }, (_, i) => (
            <rect key={i} x={110} y={540 + i * 30} width={860} height={6} fill="#7D8690" />
          ))}
          <rect x={100} y={526 + 860 * (1 - open)} width={880} height={22} rx={6} fill="#5F6770" />
        </g>
        <rect y="1400" width="1080" height="520" fill="#BDB6A8" />
      </g>
    </g>
  );
}

/** Hearts floating up. */
export function Hearts({ f, x, y }: { f: number; x: number; y: number }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, i) => {
        const t = (f - i * 6) / 40;
        if (t < 0 || t > 1.2) return null;
        const hx = x + Math.sin(i * 2.1 + t * 4) * 120 + (i - 4) * 30;
        const hy = y - t * 520;
        const s = 1.2 + (i % 3) * 0.4;
        return (
          <path
            key={i}
            transform={`translate(${hx} ${hy}) scale(${s})`}
            d="M0 12C-18 0-20-12-10-16C-5-18-1-15 0-10C1-15 5-18 10-16C20-12 18 0 0 12Z"
            fill="#E0344B"
            opacity={Math.min(1, 1.2 - t)}
          />
        );
      })}
    </g>
  );
}

/** Five stars, filled one by one. */
export function StarRow({ x, y, filled, f }: { x: number; y: number; filled: number; f: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const on = filled > i;
        const pulse = on
          ? 1 + 0.25 * Math.exp(-Math.max(0, filled - i - 1) * 4) * Math.abs(Math.sin(f / 3))
          : 1;
        return (
          <g key={i} transform={`translate(${(i - 2) * 170} 0) scale(${pulse * 1.5})`}>
            <path
              d="M0 -50L14 -16L50 -14L22 8L32 44L0 24L-32 44L-22 8L-50 -14L-14 -16Z"
              fill={on ? 'url(#gold)' : '#3A3F48'}
              stroke={on ? '#B07A00' : '#2A2D33'}
              strokeWidth="5"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </g>
  );
}

export { INK };
