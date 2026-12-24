import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Music } from '../kit/HowTo';
import { EndCard, TitleCard } from '../kit/Cards';
import { ease, mix, pop } from '../kit/motion';
import { Phone } from '../kit/Phone';
import { Stage, type Step } from '../kit/Stage';
import { Tap, type TapStop } from '../kit/Tap';
import { Typed, money } from '../kit/Text';
import { AppBar, Avatar, Button, Chip, Field, Option, Panel, PotCard, SectionLabel } from '../kit/ui';
import { C } from '../theme';

/** Frames (30 fps). The phone part runs from INTRO to OUTRO. */
const INTRO = 96;
const OUTRO = 1236;
export const CREATE_EKUB_FRAMES = OUTRO + 150;

const STEPS: Step[] = [
  { at: 0, title: 'Tap Create', note: 'Open the Ekubs tab. Create is at the bottom of the list.' },
  { at: 120, title: 'Give it a name', note: 'One your members will recognise. Then choose who can join.' },
  {
    at: 294,
    title: 'Set the money',
    note: 'How much each pays, how many members, how often. The pot adds up as you go.',
  },
  {
    at: 504,
    title: 'Choose the payout order',
    note: 'Who takes the pot in which round. A random draw is open: anyone can check it.',
  },
  {
    at: 684,
    title: 'Read the agreement',
    note: 'Written from your answers. Every member accepts exactly this text.',
  },
  {
    at: 834,
    title: 'Create, then invite',
    note: 'Share the link on Telegram, or show the QR code to people near you.',
  },
];

/** Where each part of the form sits, in screen points from the top of the scroll area. */
const Y = { basics: 0, money: 392, more: 806, agreement: 1112, create: 1380 };
/** How far the form is scrolled while each step is on screen. */
const SCROLL: Array<[at: number, y: number]> = [
  [120, 0],
  [294, 360],
  [504, 774],
  [684, 1060],
  [834, 1292],
];

function scrollAt(f: number): number {
  let y = 0;
  for (let i = 0; i < SCROLL.length; i++) {
    const [at, to] = SCROLL[i]!;
    const from = i === 0 ? 0 : SCROLL[i - 1]![1];
    const t = ease(f, at - 4, at + 20);
    if (f >= at - 4) y = mix(from, to, t);
  }
  return y;
}

/** Where the finger goes (screen points), and when it presses. */
const TAPS: TapStop[] = [
  { at: 60, x: 300, y: 470 },
  { at: 96, x: 318, y: 545, press: true },
  { at: 150, x: 200, y: 175 },
  { at: 156, x: 190, y: 178, press: true },
  { at: 240, x: 200, y: 352 - 0 },
  { at: 246, x: 200, y: 352, press: true },
  { at: 320, x: 200, y: 92 + 40 + Y.money + 160 - 360 },
  { at: 326, x: 200, y: 92 + 40 + Y.money + 160 - 360, press: true },
  { at: 380, x: 200, y: 92 + 40 + Y.money + 252 - 360, press: true },
  { at: 440, x: 252, y: 92 + Y.money + 358 - 360 },
  { at: 448, x: 252, y: 92 + Y.money + 358 - 360, press: true },
  { at: 560, x: 200, y: 92 + Y.more + 268 - 774 },
  { at: 568, x: 200, y: 92 + Y.more + 268 - 774, press: true },
  { at: 740, x: 200, y: 500 },
  { at: 860, x: 200, y: 92 + Y.create + 26 - 1292 },
  { at: 868, x: 200, y: 92 + Y.create + 26 - 1292, press: true },
  { at: 960, x: 120, y: 560 },
  { at: 976, x: 120, y: 560, press: true },
];

export function CreateEkub() {
  return (
    <AbsoluteFill>
      <Music file="guide.wav" total={CREATE_EKUB_FRAMES} volume={0.34} />
      {TAPS.filter((t) => t.press).map((t) => (
        <Sequence key={t.at} from={INTRO + t.at} durationInFrames={8}>
          <Audio src={staticFile('audio/tap.wav')} volume={0.55} />
        </Sequence>
      ))}
      <Sequence from={INTRO + 882} durationInFrames={48}>
        <Audio src={staticFile('audio/done.wav')} volume={0.5} />
      </Sequence>
      <Sequence durationInFrames={INTRO + 8}>
        <TitleCard kicker="HOW TO" lines={['Create', 'an Ekub']} length="Under a minute" />
      </Sequence>
      <Sequence from={INTRO} durationInFrames={OUTRO - INTRO}>
        <PhonePart />
      </Sequence>
      <Sequence from={OUTRO}>
        <EndCard
          line={['Your Ekub.', 'Your people.', 'Your turn.']}
          sub="When everyone has joined and confirmed, the first round starts."
          foot="More short guides in Discover → How-to videos"
        />
      </Sequence>
    </AbsoluteFill>
  );
}

function PhonePart() {
  const f = useCurrentFrame();
  const len = OUTRO - INTRO;
  // The phone rises in, and leaves the same way.
  const rise = pop(f, 0, 120, 18);
  const fall = ease(f, len - 14, len);
  const toForm = ease(f, 104, 122);
  const sheet = pop(f, 902, 140, 20);
  const scroll = scrollAt(f);
  const zoom = 1 + 0.16 * (ease(f, 392, 410) - ease(f, 470, 490));
  return (
    <Stage steps={STEPS} end={len}>
      <Phone
        style={{
          left: 122,
          top: 600 + (1 - rise) * 500 + fall * 900,
          transform: `scale(${zoom})`,
          transformOrigin: '50% 22%',
        }}
      >
        <div style={{ position: 'relative', height: 900, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, transform: `translateX(${-toForm * 100}%)` }}>
            <EkubList pressed={f >= 96 && f < 108} />
          </div>
          <div style={{ position: 'absolute', inset: 0, transform: `translateX(${(1 - toForm) * 100}%)` }}>
            <AppBar title="New Ekub" back />
            <div
              style={{ position: 'absolute', top: 52, left: 0, right: 0, height: 900, overflow: 'hidden' }}
            >
              <div style={{ transform: `translateY(${-scroll}px)`, padding: '0 16px' }}>
                <Form f={f} />
              </div>
            </div>
          </div>
          {f >= 880 && <Snack f={f} />}
          {f >= 902 && <InviteSheet p={sheet} />}
        </div>
        <Tap appear={40} leave={1040} stops={TAPS} />
      </Phone>
    </Stage>
  );
}

/** My Ekubs, with the Create button. */
function EkubList({ pressed }: { pressed: boolean }) {
  return (
    <div>
      <AppBar title="My Ekubs" />
      <div style={{ padding: '4px 16px' }}>
        {[
          ['Family Ekub', 'Round 4 of 8 · Your turn: round 6', '2,000 birr monthly'],
          ['Office Friday', 'Round 2 of 12 · Paid this round', '500 birr weekly'],
        ].map(([name, line, amount]) => (
          <Panel key={name} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 10 }}>
            <Avatar name={name!} square size={44} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.ink }}>{name}</div>
              <div style={{ fontSize: 13, color: C.ink3, marginTop: 2 }}>{line}</div>
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2 }}>{amount}</div>
          </Panel>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          right: 18,
          top: 520,
          height: 52,
          padding: '0 20px',
          borderRadius: 16,
          background: C.sun,
          color: C.sunInk,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontWeight: 700,
          fontSize: 16,
          boxShadow: '0 4px 12px rgba(22,24,29,0.18)',
          transform: `scale(${pressed ? 0.94 : 1})`,
        }}
      >
        <span style={{ fontSize: 22, lineHeight: 1 }}>+</span> Create
      </div>
    </div>
  );
}

function Form({ f }: { f: number }) {
  const nameFocus = f >= 156 && f < 246;
  const payFocus = f >= 326 && f < 380;
  const membersFocus = f >= 380 && f < 440;
  const monthly = f >= 448;
  const pay = f >= 340 ? 1000 : 0;
  const members = f >= 392 ? 10 : 0;
  // The pot counts up once both numbers are in.
  const pot =
    pay && members ? interpolate(f, [396, 430], [0, pay * members], { extrapolateRight: 'clamp' }) : 0;
  const random = f >= 568;
  return (
    <div style={{ position: 'relative', height: 1600 }}>
      <div style={{ position: 'absolute', top: Y.basics, left: 0, right: 0 }}>
        <SectionLabel>The basics</SectionLabel>
        <Field label="Name" hint={'Like "Merkato traders" or "Family Ekub"'} focused={nameFocus}>
          {f >= 160 ? <Typed text="Merkato Traders" at={160} /> : null}
        </Field>
        <Field label="What it is for (optional)" placeholder="Stock for the new season" />
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '4px 2px 8px' }}>
          Who can join
        </div>
        <Option title="Only people I invite" body="Members join with your invitation code." on={f >= 246} />
        <Option title="Anyone, after I approve" body="Listed in Discover. You decide who joins." />
      </div>
      <div style={{ position: 'absolute', top: Y.money, left: 0, right: 0 }}>
        <SectionLabel>Money and time</SectionLabel>
        <PotCard
          amount={pot ? money(pot) : '—'}
          sub={members ? `${members} rounds · first round 1 February` : 'Fill in the amounts below'}
        />
        <div style={{ height: 12 }} />
        <Field label="Each member pays" suffix="birr" focused={payFocus}>
          {f >= 330 ? <Typed text="1,000" at={330} cps={10} /> : null}
        </Field>
        <Field label="Members" hint="Also the number of rounds" focused={membersFocus}>
          {f >= 384 ? <Typed text="10" at={384} cps={8} /> : null}
        </Field>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '4px 2px 8px' }}>How often</div>
        <div>
          <Chip label="Weekly" />
          <Chip label="Every 2 weeks" />
          <Chip label="Monthly" on={monthly} />
        </div>
      </div>
      <div style={{ position: 'absolute', top: Y.more, left: 0, right: 0 }}>
        <SectionLabel>More settings</SectionLabel>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '4px 2px 8px' }}>
          Payout order
        </div>
        <Option title="In the order members joined" body="First to join, first to receive." on={!random} />
        <Option title="The organiser sets the order" body="You choose who receives in which round." />
        <Option
          title="Drawn at random, in the open"
          body="An open draw once everyone has confirmed. Anyone can check it."
          on={random}
        />
      </div>
      <div style={{ position: 'absolute', top: Y.agreement, left: 0, right: 0 }}>
        <SectionLabel>The agreement</SectionLabel>
        <Panel style={{ fontSize: 13.5, lineHeight: 1.5, color: C.ink2 }}>
          {[
            'We are 10 members of Merkato Traders.',
            'Each of us pays 1,000 birr every month, before the 5th at 6 pm.',
            'Each round one member receives 10,000 birr.',
            'The order is drawn at random, in the open, once everyone has confirmed.',
            'A payment more than 48 hours late is marked late.',
          ].map((line, i) => (
            <div key={line} style={{ opacity: ease(f, 690 + i * 14, 704 + i * 14), marginBottom: 4 }}>
              {line}
            </div>
          ))}
        </Panel>
      </div>
      <div style={{ position: 'absolute', top: Y.create, left: 0, right: 0 }}>
        <Button style={{ transform: `scale(${f >= 868 && f < 878 ? 0.96 : 1})` }}>Create</Button>
        <div style={{ fontSize: 12.5, color: C.ink3, textAlign: 'center', marginTop: 8 }}>
          You can change everything until the Ekub starts.
        </div>
      </div>
    </div>
  );
}

function Snack({ f }: { f: number }) {
  const p = ease(f, 880, 892) * (1 - ease(f, 940, 952));
  return (
    <div
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: 560 - p * 40,
        opacity: p,
        background: C.ink,
        color: '#fff',
        borderRadius: 12,
        padding: '14px 16px',
        fontSize: 14,
        fontWeight: 500,
      }}
    >
      Your Ekub is ready. Now invite members.
    </div>
  );
}

/** The invite sheet: a link, its QR code, and Telegram. */
function InviteSheet({ p }: { p: number }) {
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: `rgba(22,24,29,${0.35 * p})` }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 150 + (1 - p) * 600,
          height: 700,
          background: C.surface,
          borderRadius: '24px 24px 0 0',
          padding: '12px 20px',
        }}
      >
        <div
          style={{ width: 40, height: 4, borderRadius: 2, background: '#C9CCD2', margin: '0 auto 14px' }}
        />
        <div style={{ fontSize: 19, fontWeight: 700, color: C.ink }}>A link</div>
        <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 4, lineHeight: 1.4 }}>
          Send it on Telegram or show the QR code. Anyone with it can ask to join.
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '18px 0' }}>
          <Qr />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button style={{ flex: 1, background: '#229ED9' }}>Telegram</Button>
          <Button kind="outline" style={{ flex: 1 }}>
            Copy link
          </Button>
        </div>
      </div>
    </>
  );
}

/** A QR-looking code drawn from a fixed pattern (not a real link). */
function Qr() {
  const n = 21;
  const cells: boolean[] = [];
  let seed = 7;
  for (let i = 0; i < n * n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    cells.push(seed % 100 < 47);
  }
  const finder = (x: number, y: number) =>
    [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ].some(([fx, fy]) => x >= fx! && x < fx! + 7 && y >= fy! && y < fy! + 7);
  const finderOn = (x: number, y: number) => {
    const [fx, fy] = x < 7 && y < 7 ? [0, 0] : x >= n - 7 && y < 7 ? [n - 7, 0] : [0, n - 7];
    const dx = x - fx!;
    const dy = y - fy!;
    const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    return ring !== 2;
  };
  const size = 168;
  const cell = size / n;
  return (
    <svg
      width={size}
      height={size}
      style={{ background: '#fff', padding: 8, border: `1px solid ${C.line}`, borderRadius: 12 }}
    >
      {cells.map((on, i) => {
        const x = i % n;
        const y = Math.floor(i / n);
        const fill = finder(x, y) ? finderOn(x, y) : on;
        return fill ? (
          <rect key={i} x={x * cell} y={y * cell} width={cell + 0.3} height={cell + 0.3} fill={C.ink} />
        ) : null;
      })}
    </svg>
  );
}
