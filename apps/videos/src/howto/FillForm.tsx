import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { ease, pop } from '../kit/motion';
import { Icon, Line, Pill, Sheet, Snack, Stars } from '../kit/more';
import { Typed } from '../kit/Text';
import { AppBar, Avatar, Button, Panel, PotCard } from '../kit/ui';
import { C } from '../theme';
import { inScroll, pressed, Scroll, scrollAt } from './common';

const STOPS: Array<[number, number]> = [
  [180, 200],
  [260, 420],
  [330, 660],
];
const ASK_Y = 1000;
const SHEET = 452;

export const fillForm: HowToSpec = {
  id: 'how-to-fill-in-the-form',
  title: ['Fill in the', 'join form'],
  length: 'About 1 minute',
  len: 780,
  steps: [
    {
      at: 0,
      title: 'Find an Ekub in Discover',
      note: 'Swipe through the cards. Tap one to see everything about it.',
    },
    {
      at: 150,
      title: 'Read what you get and pay',
      note: 'The pot, your payment, the rules and the agreement.',
    },
    { at: 330, title: 'Check you can join', note: 'Each requirement gets a tick. All ticked? You can ask.' },
    {
      at: 452,
      title: 'Write a note and send',
      note: 'The organiser sees your name, your ID level and how many Ekubs you have finished.',
    },
    {
      at: 650,
      title: 'Wait for the answer',
      note: 'It shows under Your requests. We tell you when the organiser answers.',
    },
  ],
  taps: [
    { at: 30, x: 300, y: 330 },
    { at: 50, x: 300, y: 330 },
    { at: 70, x: 120, y: 330 },
    { at: 112, x: 195, y: 465, press: true },
    { at: 440, x: 195, y: inScroll(ASK_Y + 26, 660), press: true },
    { at: 486, x: 195, y: 515, press: true },
    { at: 608, x: 195, y: 600, press: true },
  ],
  done: [616],
  end: {
    line: ['Find it.', 'Read it.', 'Ask to join.'],
    sub: 'Organisers answer in the app. If the Ekub is full, you go on its waiting list.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <Deck f={f} />],
          [124, <Details f={f} />],
          [640, <Requests f={f} />],
        ]}
      />
      <Sheet p={pop(f, SHEET, 140, 20) * (1 - ease(f, 616, 632))} top={300}>
        <AskSheet f={f} />
      </Sheet>
      <Snack f={f} from={618} to={700} text="Request sent. The organiser will answer." y={520} />
    </>
  ),
};

function Organiser({ size = 36 }: { size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Avatar name="Selam Getachew" size={size} />
      <div>
        <div style={{ fontSize: 13.5, color: C.ink2 }}>Organised by Selam G.</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Stars value={4.6} size={14} />{' '}
          <span style={{ fontSize: 12.5, color: C.ink3 }}>4.6 · Verified organiser</span>
        </div>
      </div>
    </div>
  );
}

function Deck({ f }: { f: number }) {
  // The first card is swiped away to show the second, then the finger comes back to it.
  const swipe = ease(f, 52, 70) * (1 - ease(f, 72, 92));
  return (
    <>
      <AppBar title="Find an Ekub" />
      <At y={56}>
        <div
          style={{
            height: 44,
            borderRadius: 12,
            background: C.surface,
            border: `1px solid ${C.line}`,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 12px',
            color: C.ink3,
            fontSize: 15,
          }}
        >
          <Icon name="search" size={18} color={C.ink3} /> Search by name
        </div>
      </At>
      <At y={116}>
        <div style={{ transform: `translateX(${-swipe * 70}px) rotate(${-swipe * 3}deg)` }}>
          <Panel style={{ padding: 18, borderRadius: 22 }}>
            <Organiser />
            <div
              style={{
                fontSize: 24,
                fontWeight: 800,
                color: C.ink,
                margin: '14px 0 12px',
                letterSpacing: -0.3,
              }}
            >
              Bole Shop Owners
            </div>
            <PotCard amount="20,000" sub="You pay 2,000 birr each month" />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                margin: '14px 2px 4px',
                fontSize: 13.5,
                color: C.ink2,
              }}
            >
              <span>4 of 10 places left</span>
              <span>Starts 1 March</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: C.sunken, margin: '6px 2px 16px' }}>
              <div style={{ width: '60%', height: '100%', borderRadius: 3, background: C.ink }} />
            </div>
            <Button style={{ transform: `scale(${pressed(f, 112)})` }}>See details</Button>
          </Panel>
        </div>
      </At>
    </>
  );
}

function Details({ f }: { f: number }) {
  const ticks = [
    ['Your ID is checked (Basic or higher)', 344],
    ['A place is left', 356],
    ['You are not already a member', 368],
  ] as const;
  return (
    <Scroll f={f} stops={STOPS} title="Bole Shop Owners">
      <At y={8}>
        <Organiser size={42} />
      </At>
      <At y={64}>
        <Panel style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13.5, color: C.ink2 }}>Organizer's payment record</span>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>24 of 25 on time</span>
        </Panel>
      </At>
      <At y={134}>
        <PotCard amount="20,000" sub="You pay 2,000 birr each month · 10 rounds" />
      </At>
      <At y={250}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 4 }}>The rules</div>
        <Line k="How often" v="Monthly" />
        <Line k="Members" v="10" />
        <Line k="Starts" v="1 March" />
        <Line k="Grace period" v="48 hours" />
        <Line k="Payout order" v="Drawn at random, in the open" />
        <Line k="Collected by" v="Paid to whoever's turn it is" />
      </At>
      <At y={520}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>The agreement</div>
        <Panel style={{ fontSize: 13, lineHeight: 1.5, color: C.ink2 }}>
          We are 10 shop owners in Bole. Each of us pays 2,000 birr every month, before the 1st at 6 pm. Each
          round one member receives 20,000 birr. The order is drawn at random, in the open, once everyone has
          confirmed.
        </Panel>
      </At>
      <At y={720}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Can you join?</div>
        <Panel>
          {ticks.map(([text, t]) => (
            <div key={text} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: f >= t ? C.goodSoft : C.sunken,
                  display: 'grid',
                  placeItems: 'center',
                  transform: `scale(${f >= t ? 0.8 + 0.2 * pop(f, t) : 1})`,
                }}
              >
                {f >= t && <Icon name="check" size={15} color={C.good} stroke={2.6} />}
              </span>
              <span style={{ fontSize: 14, color: C.ink }}>{text}</span>
            </div>
          ))}
        </Panel>
      </At>
      <At y={ASK_Y - 64}>
        <div style={{ fontSize: 12.5, color: C.ink3, lineHeight: 1.4 }}>
          Asking to join means you accept the rules and the agreement above.
        </div>
      </At>
      <At y={ASK_Y}>
        <Button kind="sun" style={{ transform: `scale(${pressed(f, 440)})` }}>
          Ask to join
        </Button>
      </At>
      <div style={{ height: 1500 }} />
    </Scroll>
  );
}

function AskSheet({ f }: { f: number }) {
  const focused = f >= 486 && f < 608;
  return (
    <div>
      <div style={{ fontSize: 19, fontWeight: 700, color: C.ink }}>Ask to join</div>
      <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 4, lineHeight: 1.4 }}>
        The organiser sees your name, your ID level and how many Ekubs you have finished.
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '14px 2px 6px' }}>
        A note to the organiser (optional)
      </div>
      <div
        style={{
          height: 86,
          borderRadius: 12,
          border: `${focused ? 2 : 1}px solid ${focused ? C.ink : '#C9CCD2'}`,
          padding: focused ? '11px 13px' : '12px 14px',
          fontSize: 15,
          color: C.ink,
          lineHeight: 1.4,
        }}
      >
        {f >= 494 ? (
          <Typed text="I have a shop on Bole Road and can pay on the 1st of each month." at={494} cps={18} />
        ) : null}
      </div>
      <div style={{ height: 16 }} />
      <Button style={{ transform: `scale(${pressed(f, 608)})` }}>Send request</Button>
    </div>
  );
}

function Requests({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Find an Ekub" />
      <At y={60}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Your requests</div>
        <Panel
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            transform: `translateY(${(1 - pop(f, 652)) * 20}px)`,
          }}
        >
          <Avatar name="Bole Shop Owners" square size={44} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15.5, fontWeight: 700, color: C.ink }}>Bole Shop Owners</div>
            <div style={{ fontSize: 13, color: C.ink3, marginTop: 2 }}>2,000 birr monthly · sent today</div>
            <Pill tone="gold" style={{ marginTop: 8 }}>
              Waiting for the organiser
            </Pill>
          </div>
        </Panel>
      </At>
    </>
  );
}
