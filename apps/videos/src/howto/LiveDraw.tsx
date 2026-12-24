import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { ease, mix, pop } from '../kit/motion';
import { Banner, DoneTick, Icon, Pill, Row } from '../kit/more';
import { AppBar, Avatar, Button, Panel, PotCard } from '../kit/ui';
import { C, FONT } from '../theme';

const ORDER = [
  'Selam G.',
  'Yonas B.',
  'Meron T.',
  'Hanna T.',
  'Dawit A.',
  'Liya H.',
  'Samuel G.',
  'Tigist W.',
  'Abel K.',
  'Ruth M.',
];
const DRAW = 330;
const EVERY = 22;

export const liveDraw: HowToSpec = {
  id: 'how-to-live-draw',
  title: ['How the', 'live draw works'],
  length: 'Under a minute',
  len: 760,
  steps: [
    {
      at: 0,
      title: 'The draw is announced',
      note: 'You get a message with the time. Open the Ekub a little before.',
    },
    {
      at: 140,
      title: 'A sealed fingerprint comes first',
      note: 'Published before anyone can know the order, so nobody can change it.',
    },
    { at: 300, title: 'Watch the order appear', note: 'Everyone sees each turn at the same moment.' },
    {
      at: 580,
      title: 'Your phone checks it',
      note: 'The seed matches the fingerprint, and the order follows from the seed.',
    },
  ],
  taps: [
    { at: 84, x: 200, y: 40 + 310 },
    { at: 100, x: 200, y: 40 + 310, press: true },
  ],
  done: [628],
  end: {
    line: ['Drawn in the open.', 'Checked on', 'your phone.'],
    sub: 'Nobody, not even the organiser, can choose the order of a random draw.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <EkubPage f={f} />],
          [112, <Draw f={f} />],
        ]}
      />
      <Banner
        f={f}
        from={10}
        to={80}
        title="Merkato Traders"
        body="Live draw today at 7:00 pm. Open the Ekub a few minutes before."
      />
    </>
  ),
};

function EkubPage({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Merkato Traders" back />
      <At y={56}>
        <PotCard amount="10,000" sub="10 members · monthly · starts after the draw" />
      </At>
      <At y={170}>
        <Panel style={{ background: C.goldSoft, border: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="dice" size={22} />
            <span style={{ fontSize: 16, fontWeight: 700, color: C.ink }}>Live draw at 7:00 pm</span>
          </div>
          <div style={{ fontSize: 13.5, color: C.ink2, marginTop: 6, lineHeight: 1.4 }}>
            Everyone watches the order appear at the same moment.
          </div>
        </Panel>
      </At>
      <At y={282}>
        <Panel style={{ padding: 0, overflow: 'hidden' }}>
          <Row icon="dice" title="Live draw" sub="10 members in the draw" pressed={f >= 100 && f < 112} />
        </Panel>
      </At>
    </>
  );
}

function Draw({ f }: { f: number }) {
  const shown = Math.max(0, Math.min(ORDER.length, Math.floor((f - DRAW) / EVERY) + 1));
  const listY = 300;
  // The list follows the newest turn once it reaches the bottom of the screen.
  const scroll = Math.max(0, mix(0, 1, ease(f, DRAW + 4 * EVERY, DRAW + 10 * EVERY)) * 330);
  const countdown = f >= 300 && f < DRAW ? 3 - Math.floor((f - 300) / 10) : null;
  return (
    <>
      <AppBar title="Live draw" back />
      <div style={{ position: 'absolute', top: 52, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
        <div
          style={{ position: 'relative', transform: `translateY(${-mix(scroll, 560, ease(f, 580, 602))}px)` }}
        >
          <At y={6}>
            <div style={{ fontSize: 21, fontWeight: 700, color: C.ink }}>Live draw at 7:00 pm</div>
            <div style={{ fontSize: 13.5, color: C.ink2, marginTop: 4 }}>10 members in the draw</div>
          </At>
          <At y={70}>
            <Panel style={{ transform: `scale(${f >= 150 && f < 290 ? 1 + 0.03 * ease(f, 150, 170) : 1})` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icon name="shield" size={20} />
                <span style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>Sealed fingerprint</span>
              </div>
              <div
                style={{
                  fontFamily: 'Consolas, monospace',
                  fontSize: 14,
                  color: C.ink,
                  margin: '10px 0 8px',
                  letterSpacing: 0.5,
                  wordBreak: 'break-all',
                }}
              >
                9f2c 41ab 07d3 e6c8 5b10 a7e2 3c91 d04f
              </div>
              <div style={{ fontSize: 12.5, color: C.ink3, lineHeight: 1.4 }}>
                Published 6:30 pm, before anyone could know the order. After the draw, your phone checks that
                the seed matches it.
              </div>
            </Panel>
          </At>
          <At y={listY - 30}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>
              {shown === ORDER.length ? 'Every turn is drawn' : 'The order'}
            </div>
          </At>
          <At y={listY}>
            {ORDER.map((name, i) => {
              const at = DRAW + i * EVERY;
              const visible = f >= at;
              const you = name === 'Hanna T.';
              // A few names flick past before each turn lands, like cards being turned.
              const rolling = f >= at && f < at + 8;
              const label = rolling ? ORDER[(i + Math.floor(f / 2) * 3) % ORDER.length]! : name;
              return (
                <div
                  key={name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    height: 50,
                    padding: '0 12px',
                    marginBottom: 6,
                    borderRadius: 12,
                    background: !visible ? C.sunken : you ? C.sun : C.surface,
                    border: `1px solid ${visible ? C.line : 'transparent'}`,
                    transform: `scale(${visible ? 0.94 + 0.06 * pop(f, at, 220, 16) : 1})`,
                  }}
                >
                  <span style={{ width: 54, fontSize: 13, fontWeight: 700, color: C.ink2 }}>
                    Turn {i + 1}
                  </span>
                  {visible && <Avatar name={label} size={30} />}
                  <span
                    style={{
                      flex: 1,
                      fontSize: 15,
                      fontWeight: 600,
                      color: C.ink,
                      opacity: rolling ? 0.5 : 1,
                    }}
                  >
                    {visible ? (you && !rolling ? 'Hanna T. (you)' : label) : ''}
                  </span>
                  {visible && you && !rolling && (
                    <Pill style={{ background: C.ink, color: '#fff' }}>Your turn</Pill>
                  )}
                </div>
              );
            })}
          </At>
          <At y={listY + 560 + 20}>
            <Panel>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
                Checked on this phone
              </div>
              {[
                ['The seed matches the sealed fingerprint', 606],
                ['The order follows from the seed', 622],
              ].map(([text, t]) => (
                <div
                  key={text as string}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}
                >
                  <DoneTick f={f} at={t as number} size={26} />
                  <span style={{ fontSize: 14, color: C.ink }}>{text}</span>
                </div>
              ))}
              <div style={{ fontSize: 12.5, color: C.ink3, marginTop: 8, fontFamily: 'Consolas, monospace' }}>
                Seed 3c81 e0f4 92ad 17b6 …
              </div>
              <Button kind="outline" style={{ marginTop: 12, height: 44 }}>
                Watch again
              </Button>
            </Panel>
          </At>
          <div style={{ height: 1600 }} />
        </div>
      </div>
      {countdown !== null && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(241,242,244,0.85)',
            zIndex: 5,
          }}
        >
          <span
            style={{
              fontFamily: FONT.wide,
              fontWeight: 800,
              fontSize: 120,
              color: C.ink,
              transform: `scale(${1.3 - 0.3 * pop(f, 300 + (3 - countdown) * 10, 260, 18)})`,
            }}
          >
            {countdown}
          </span>
        </div>
      )}
    </>
  );
}
