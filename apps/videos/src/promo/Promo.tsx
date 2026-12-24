import type { ReactNode } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Mark } from '../kit/Cards';
import { Music } from '../kit/HowTo';
import { ease, mix, pop } from '../kit/motion';
import { Amount, DoneTick, Line, Pill, Provider, Stars } from '../kit/more';
import { Phone } from '../kit/Phone';
import { AppBar, Avatar, Panel, PotCard } from '../kit/ui';
import { C, FONT } from '../theme';

/** The promo's music is 108 bpm: cuts land on bar lines, things appear on beats. */
const BEAT = (30 * 60) / 108;
const b = (n: number) => Math.round(n * BEAT);
const BAR = 4;

const SCENES = {
  open: [0, 2],
  circle: [2, 6],
  paid: [6, 8],
  draw: [8, 10],
  record: [10, 12],
  pay: [12, 14],
  telegram: [14, 16],
  close: [16, 19],
} as const;

export const PROMO_FRAMES = b(SCENES.close[1] * BAR);

export function Promo() {
  const scene = (key: keyof typeof SCENES, node: ReactNode) => {
    const [from, to] = SCENES[key];
    return (
      <Sequence key={key} from={b(from * BAR)} durationInFrames={b(to * BAR) - b(from * BAR)}>
        {node}
      </Sequence>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.sun, fontFamily: FONT.sans }}>
      <Music file="promo.wav" total={PROMO_FRAMES} volume={0.6} />
      {scene('open', <Open />)}
      {scene('circle', <Circle />)}
      {scene(
        'paid',
        <Shot
          title={['See who', 'has paid.']}
          sub="No more chasing anyone."
          screen={(f) => <WhoPaid f={f} />}
        />,
      )}
      {scene(
        'draw',
        <Shot
          title={['A draw nobody', 'can fix.']}
          sub="Every phone checks it."
          screen={(f) => <Draw f={f} />}
        />,
      )}
      {scene(
        'record',
        <Shot
          title={['Join people', 'with a record.']}
          sub="Stars for paying on time."
          screen={(f) => <Record f={f} />}
        />,
      )}
      {scene(
        'pay',
        <Shot
          title={['Pay with telebirr', 'or CBE Birr.']}
          sub="A receipt every time."
          screen={(f) => <Pay f={f} />}
        />,
      )}
      {scene(
        'telegram',
        <Shot
          title={['Reminders on', 'Telegram.']}
          sub="In Amharic, Afaan Oromo or English."
          screen={(f) => <Telegram f={f} />}
        />,
      )}
      {scene('close', <Close />)}
      {[b(SCENES.pay[0] * BAR) + b(3), b(SCENES.paid[0] * BAR) + b(4)].map((at) => (
        <Sequence key={at} from={at} durationInFrames={8}>
          <Audio src={staticFile('audio/tap.wav')} volume={0.5} />
        </Sequence>
      ))}
      <Sequence from={b(SCENES.pay[0] * BAR) + b(5)} durationInFrames={48}>
        <Audio src={staticFile('audio/done.wav')} volume={0.4} />
      </Sequence>
    </AbsoluteFill>
  );
}

/** Words that come up on the beat, one line at a time. */
function Words({
  lines,
  at = 0,
  size = 150,
  color = C.ink,
  every = 1,
  last,
}: {
  lines: string[];
  at?: number;
  size?: number;
  color?: string;
  every?: number;
  last?: string;
}) {
  const f = useCurrentFrame();
  return (
    <>
      {lines.map((line, i) => {
        const p = pop(f, at + b(i * every), 170, 17);
        return (
          <div key={line} style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontFamily: FONT.wide,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1.0,
                letterSpacing: -size * 0.025,
                color: last && i === lines.length - 1 ? last : color,
                transform: `translateY(${(1 - p) * 110}%)`,
              }}
            >
              {line}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Opening: the mark turns on each beat, then the line. */
function Open() {
  const f = useCurrentFrame();
  const turn = Math.floor(f / BEAT) + ease(f % BEAT, 0, 6);
  return (
    <AbsoluteFill style={{ background: C.sun, padding: '0 80px', justifyContent: 'center' }}>
      <div
        style={{
          transform: `scale(${0.6 + 0.4 * pop(f, 0)})`,
          transformOrigin: 'left center',
          marginBottom: 70,
        }}
      >
        <span
          style={{
            display: 'inline-block',
            borderRadius: 42,
            boxShadow: '0 18px 40px rgba(22,24,29,0.28), 0 3px 8px rgba(22,24,29,0.18)',
            lineHeight: 0,
          }}
        >
          <Mark size={190} turn={turn} />
        </span>
      </div>
      <Words lines={['Ekub.', 'Now on', 'your phone.']} at={b(1)} every={1} size={160} />
    </AbsoluteFill>
  );
}

/** How an Ekub works, in one picture: six pay in, one takes the pot, then the next. */
function Circle() {
  const f = useCurrentFrame();
  const names = ['Hanna', 'Dawit', 'Meron', 'Yonas', 'Liya', 'Abel'];
  const cx = 540;
  const cy = 1180;
  const R = 330;
  const pos = (i: number) => ({
    x: cx + R * Math.sin((i * Math.PI) / 3),
    y: cy - R * Math.cos((i * Math.PI) / 3),
  });
  // Round one: everyone pays in on beats 0–5; the pot goes to member 2 on beat 6.
  // Round two: everyone pays again on beats 8–13; the pot goes to member 3 on beat 14.
  const round = f < b(8) ? 0 : 1;
  const r0 = round * b(8);
  const winner = round === 0 ? 2 : 3;
  const arrived = Array.from({ length: 6 }, (_, i) => f >= r0 + b(i) + 10).filter(Boolean).length;
  const handOver = ease(f, r0 + b(6), r0 + b(6) + 12);
  const potValue = arrived * 10000 * (1 - handOver);
  const pointer =
    round === 0 ? mix(0, winner, ease(f, b(5), b(6))) : mix(2, 6 + winner, ease(f, b(13), b(14)));
  const caption =
    f < b(6)
      ? ['Everyone', 'pays in.']
      : f < b(8)
        ? ['One person', 'takes the pot.']
        : f < b(14)
          ? ['Next round,', 'again.']
          : ['Until everyone', 'has had a turn.'];
  const capAt = f < b(6) ? 0 : f < b(8) ? b(6) : f < b(14) ? b(8) : b(14);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ position: 'absolute', left: 80, right: 80, top: 160 }} key={capAt}>
        <Sequence from={capAt} layout="none">
          <Words lines={caption} size={112} color="#fff" last={C.sun} every={0.5} />
        </Sequence>
      </div>
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
        <circle
          cx={cx}
          cy={cy}
          r={R}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={4}
          strokeDasharray="6 14"
        />
        <line
          x1={cx}
          y1={cy}
          x2={cx + (R - 110) * Math.sin((pointer * Math.PI) / 3)}
          y2={cy - (R - 110) * Math.cos((pointer * Math.PI) / 3)}
          stroke="#fff"
          strokeWidth={10}
          strokeLinecap="round"
        />
      </svg>
      {/* Coins: each member's payment travels into the pot on their beat. */}
      {names.map((_, i) => {
        const t0 = r0 + b(i);
        const t = ease(f, t0, t0 + 12);
        if (f < t0 || t >= 1) return null;
        const p = pos(i);
        return (
          <div
            key={`c${i}`}
            style={{
              position: 'absolute',
              left: mix(p.x, cx, t) - 22,
              top: mix(p.y, cy, t) - 22,
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: C.sun,
              border: `4px solid ${C.ink}`,
            }}
          />
        );
      })}
      {/* The pot itself, then flying to the winner. */}
      <div
        style={{
          position: 'absolute',
          left: mix(cx, pos(winner).x, handOver) - 140,
          top: mix(cy, pos(winner).y, handOver) - 140,
          width: 280,
          height: 280,
          borderRadius: '50%',
          background: C.sun,
          display: 'grid',
          placeItems: 'center',
          transform: `scale(${(1 - handOver * 0.6) * (1 + 0.06 * (pop(f, r0 + b(Math.max(0, arrived - 1)) + 10, 300, 10) - 1))})`,
          opacity: 1 - ease(f, r0 + b(7), r0 + b(7.6)),
        }}
      >
        <div style={{ textAlign: 'center', color: C.ink }}>
          <div style={{ fontFamily: FONT.wide, fontWeight: 800, fontSize: 64, letterSpacing: -1 }}>
            {Math.round(potValue / 1000)}k
          </div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>birr</div>
        </div>
      </div>
      {names.map((name, i) => {
        const p = pos(i);
        const won = i === winner && f >= r0 + b(6) + 10;
        const had = round === 1 && i === 2;
        return (
          <div
            key={name}
            style={{ position: 'absolute', left: p.x - 75, top: p.y - 75, width: 150, textAlign: 'center' }}
          >
            <div
              style={{
                width: 150,
                height: 150,
                borderRadius: '50%',
                background: won ? C.sun : had ? '#3A3D45' : '#2A2C32',
                border: `6px solid ${won ? '#fff' : 'transparent'}`,
                display: 'grid',
                placeItems: 'center',
                fontFamily: FONT.wide,
                fontWeight: 800,
                fontSize: 52,
                color: won ? C.ink : '#fff',
                transform: `scale(${won ? 1 + 0.12 * (1 - Math.min(1, (f - r0 - b(6) - 10) / 12)) : 1})`,
              }}
            >
              {name[0]}
            </div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 30, fontWeight: 600, marginTop: 8 }}>
              {name}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

/** A feature: the line in the gold band, the phone below doing it. */
function Shot({ title, sub, screen }: { title: string[]; sub: string; screen: (f: number) => ReactNode }) {
  const f = useCurrentFrame();
  const rise = pop(f, 0, 150, 19);
  return (
    <AbsoluteFill style={{ background: C.canvas }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 560, background: C.sun }} />
      <div style={{ position: 'absolute', left: 72, right: 72, top: 120 }}>
        <Words lines={title} size={104} every={0.5} />
        <div style={{ fontSize: 44, color: C.ink2, marginTop: 24, opacity: ease(f, b(1.5), b(1.5) + 10) }}>
          {sub}
        </div>
      </div>
      <Phone style={{ left: 122, top: 650 + (1 - rise) * 600 }}>
        <div style={{ position: 'relative', height: 900, overflow: 'hidden' }}>{screen(f)}</div>
      </Phone>
    </AbsoluteFill>
  );
}

function WhoPaid({ f }: { f: number }) {
  const people = [
    'Meron Tadesse',
    'Hanna Tesfaye',
    'Yonas Bekele',
    'Liya Haile',
    'Samuel Girma',
    'Abel Kassa',
  ];
  const paid = people.filter((_, i) => f >= b(1 + i * 0.75)).length;
  return (
    <>
      <AppBar title="Round 4" back />
      <div style={{ padding: '4px 16px' }}>
        <Panel>
          <div style={{ fontSize: 13.5, color: C.ink2 }}>The pot goes to Meron T.</div>
          <div style={{ marginTop: 4 }}>
            <Amount value={(paid * 1000).toLocaleString('en-US')} size={24} />{' '}
            <span style={{ fontSize: 13, color: C.ink3 }}>collected of 6,000</span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: C.sunken, marginTop: 10 }}>
            <div
              style={{ width: `${(paid / 6) * 100}%`, height: '100%', borderRadius: 3, background: C.ink }}
            />
          </div>
        </Panel>
        <div style={{ height: 12 }} />
        <Panel style={{ padding: 0, overflow: 'hidden' }}>
          {people.map((name, i) => {
            const at = b(1 + i * 0.75);
            return (
              <div
                key={name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderBottom: `1px solid ${C.line}`,
                }}
              >
                <Avatar name={name} size={34} />
                <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: C.ink }}>{name}</span>
                {f >= at ? <DoneTick f={f} at={at} size={28} /> : <Pill>Not yet</Pill>}
              </div>
            );
          })}
        </Panel>
      </div>
    </>
  );
}

function Draw({ f }: { f: number }) {
  const order = ['Selam G.', 'Yonas B.', 'Hanna T.', 'Dawit A.', 'Liya H.', 'Meron T.', 'Abel K.'];
  return (
    <>
      <AppBar title="Live draw" back />
      <div style={{ padding: '4px 16px' }}>
        <Panel style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>Sealed fingerprint</div>
          <div style={{ fontFamily: 'Consolas, monospace', fontSize: 13.5, color: C.ink, marginTop: 6 }}>
            9f2c 41ab 07d3 e6c8 5b10 a7e2
          </div>
        </Panel>
        {order.map((name, i) => {
          const at = b(1 + i * 0.5);
          const on = f >= at;
          const rolling = on && f < at + 5;
          return (
            <div
              key={name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                height: 48,
                padding: '0 12px',
                marginBottom: 6,
                borderRadius: 12,
                background: !on ? C.sunken : name === 'Hanna T.' ? C.sun : C.surface,
                border: `1px solid ${on ? C.line : 'transparent'}`,
                transform: `scale(${on ? 0.94 + 0.06 * pop(f, at, 240, 16) : 1})`,
              }}
            >
              <span style={{ width: 54, fontSize: 13, fontWeight: 700, color: C.ink2 }}>Turn {i + 1}</span>
              {on && <Avatar name={name} size={30} />}
              <span style={{ fontSize: 15, fontWeight: 600, color: C.ink, opacity: rolling ? 0.4 : 1 }}>
                {on ? (rolling ? order[(i + f) % order.length] : name) : ''}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Record({ f }: { f: number }) {
  const stars = interpolate(f, [b(1), b(3)], [0, 4.8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <>
      <AppBar title="Find an Ekub" />
      <div style={{ padding: '4px 16px' }}>
        <Panel style={{ padding: 18, borderRadius: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name="Dawit Alemu" size={46} />
            <div>
              <div style={{ fontSize: 14, color: C.ink2 }}>Organised by Dawit A.</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <Stars value={stars} size={22} />
                <span style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>{stars.toFixed(1)}</span>
              </div>
            </div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: C.ink, margin: '16px 0 12px' }}>
            Office Friday
          </div>
          <PotCard amount="6,000" sub="You pay 500 birr every Friday" />
          <div style={{ marginTop: 12 }}>
            <Line
              k="Organizer's payment record"
              v={`${Math.round(interpolate(f, [b(1), b(3)], [0, 36], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))} of 36 on time`}
            />
            <Line k="Finished Ekubs" v="3" />
          </div>
        </Panel>
      </div>
    </>
  );
}

function Pay({ f }: { f: number }) {
  const picked = f >= b(3);
  const paid = f >= b(5);
  return (
    <>
      <AppBar title="Round 4 contribution" back />
      <div style={{ padding: '4px 16px' }}>
        <Panel style={{ padding: '6px 14px', marginBottom: 14 }}>
          <Line k="Amount due" v="1,000.00 birr" bold />
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 14 }}>
            <span style={{ color: C.ink3 }}>Status</span>
            {paid ? <Pill tone="good">Paid</Pill> : <Pill tone="gold">Due</Pill>}
          </div>
        </Panel>
        <div
          style={{ transform: `translateY(${(1 - pop(f, b(1))) * 40}px)`, opacity: ease(f, b(1), b(1) + 6) }}
        >
          <Provider logo="telebirr" name="telebirr" on={picked} />
        </div>
        <div
          style={{
            transform: `translateY(${(1 - pop(f, b(1.5))) * 40}px)`,
            opacity: ease(f, b(1.5), b(1.5) + 6),
          }}
        >
          <Provider logo="cbe" name="CBE Birr" />
        </div>
        {paid && (
          <div
            style={{
              marginTop: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              transform: `scale(${0.9 + 0.1 * pop(f, b(5))})`,
            }}
          >
            <DoneTick f={f} at={b(5)} size={44} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.good }}>Paid · receipt DE-27-004812</div>
              <div style={{ fontSize: 13, color: C.ink3 }}>26 Yekatit 2019</div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Telegram({ f }: { f: number }) {
  const msgs = [
    ['Reminder: Family Ekub, round 4: 1,000 birr, by 5 March.', b(1)],
    ['ማሳሰቢያ፦ የቤተሰብ እቁብ፣ ዙር 4፦ 1,000 ብር እስከ የካቲት 26።', b(2.5)],
    ['Yaadachiisa: Ekubii Maatii, marsaa 4: qarshii 1,000, hanga Bitootessa 5.', b(4)],
  ] as const;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#DCE6EE' }}>
      <div
        style={{
          height: 56,
          background: '#fff',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '0 14px',
        }}
      >
        <span style={{ borderRadius: '50%', overflow: 'hidden', width: 38, height: 38 }}>
          <Mark size={38} />
        </span>
        <div>
          <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111' }}>Digital Ekub</div>
          <div style={{ fontSize: 12.5, color: '#7A8691' }}>bot</div>
        </div>
      </div>
      <div style={{ padding: '14px 12px' }}>
        {msgs.map(([text, at]) =>
          f >= at ? (
            <div
              key={text}
              style={{ marginBottom: 10, transform: `translateY(${(1 - pop(f, at, 220, 18)) * 20}px)` }}
            >
              <div
                style={{
                  maxWidth: 300,
                  background: '#fff',
                  borderRadius: 14,
                  padding: '10px 12px',
                  fontSize: 14.5,
                  color: '#111',
                  lineHeight: 1.45,
                  fontFamily: `${FONT.sans}, Ebrima, "Nyala", sans-serif`,
                }}
              >
                {text}
              </div>
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

function Close() {
  const f = useCurrentFrame();
  const turn = Math.floor(f / BEAT) + ease(f % BEAT, 0, 6);
  return (
    <AbsoluteFill style={{ background: C.sun, padding: '0 80px', justifyContent: 'center' }}>
      <div
        style={{
          transform: `scale(${0.7 + 0.3 * pop(f, 0)})`,
          transformOrigin: 'left center',
          marginBottom: 60,
        }}
      >
        <span
          style={{
            display: 'inline-block',
            borderRadius: 48,
            boxShadow: '0 18px 40px rgba(22,24,29,0.28), 0 3px 8px rgba(22,24,29,0.18)',
            lineHeight: 0,
          }}
        >
          <Mark size={220} turn={turn} />
        </span>
      </div>
      <Words lines={['Digital', 'Ekub']} size={170} at={b(1)} />
      <div
        style={{
          fontSize: 50,
          color: C.ink,
          marginTop: 40,
          fontWeight: 600,
          opacity: ease(f, b(3), b(3) + 10),
        }}
      >
        Save together. Take your turn.
      </div>
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          bottom: 140,
          fontSize: 34,
          color: C.ink,
          opacity: 0.75 * ease(f, b(5), b(5) + 10),
          borderTop: `3px solid ${C.ink}`,
          paddingTop: 30,
        }}
      >
        On Android, on the web and in Telegram
      </div>
    </AbsoluteFill>
  );
}
