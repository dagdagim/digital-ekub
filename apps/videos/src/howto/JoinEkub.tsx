import { interpolate } from 'remotion';
import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { Banner, CodeBoxes, DoneTick, Lead, Line, Stars, typedAt } from '../kit/more';
import { Typed } from '../kit/Text';
import { AppBar, Avatar, Button, Field, Panel, PotCard } from '../kit/ui';
import { C } from '../theme';
import { inScroll, pressed, Scroll } from './common';

const STOPS: Array<[number, number]> = [
  [200, 220],
  [300, 400],
];
const ACCEPT = 790;
const SMS = '730451';

export const joinEkub: HowToSpec = {
  id: 'how-to-join-ekub',
  title: ['Join someone', "else's Ekub"],
  length: 'About 1 minute',
  len: 800,
  steps: [
    {
      at: 0,
      title: 'Type or paste the invitation',
      note: 'The code or link the organiser sent you. Then tap Preview.',
    },
    {
      at: 150,
      title: 'Read before you join',
      note: "The amount, the pot, the organiser's record and the agreement.",
    },
    { at: 360, title: 'Accept and join', note: 'Joining means you accept the rules as shown.' },
    { at: 430, title: 'Sign the agreement', note: 'With your finger, the way you sign on paper.' },
    { at: 560, title: 'Confirm with the SMS code', note: 'Signing confirms your place in this Ekub.' },
  ],
  taps: [
    { at: 18, x: 195, y: 40 + 196 },
    { at: 24, x: 195, y: 40 + 196, press: true },
    { at: 112, x: 195, y: 40 + 280, press: true },
    { at: 396, x: 195, y: inScroll(ACCEPT + 26, 400), press: true },
    { at: 448, x: 36, y: 290 },
    { at: 458, x: 68, y: 240 },
    { at: 466, x: 80, y: 262 },
    { at: 474, x: 114, y: 266 },
    { at: 484, x: 148, y: 268 },
    { at: 494, x: 178, y: 270 },
    { at: 502, x: 202, y: 274 },
    { at: 510, x: 236, y: 266 },
    { at: 516, x: 278, y: 270 },
    { at: 522, x: 334, y: 254 },
    { at: 548, x: 195, y: 416, press: true },
    { at: 590, x: 320, y: 610 },
    { at: 680, x: 195, y: 552, press: true },
  ],
  done: [692],
  end: {
    line: ['Read it.', 'Sign it.', "You're in."],
    sub: 'A signed copy of the agreement is kept for you, as a PDF.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <Code f={f} />],
          [124, <Preview f={f} />],
          [412, <Sign f={f} />],
        ]}
      />
      <Banner
        f={f}
        from={566}
        to={640}
        title="Messages · Digital Ekub"
        body={`Your Digital Ekub code is ${SMS}. Do not share it.`}
      />
    </>
  ),
};

function Code({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Join with an invitation" back />
      <At y={64}>
        <Lead
          title="Your invitation"
          body="Type the code the organiser sent you, or paste the link. Then tap Preview."
        />
      </At>
      <At y={150}>
        <Field label="Invitation code or link" focused={f >= 24 && f < 112}>
          {f >= 32 ? <Typed text="7MX2-Q9KD" at={32} cps={8} /> : null}
        </Field>
      </At>
      <At y={254}>
        <Button style={{ transform: `scale(${pressed(f, 112)})` }}>Preview</Button>
      </At>
    </>
  );
}

function Preview({ f }: { f: number }) {
  return (
    <Scroll f={f} stops={STOPS} title="Office Friday">
      <At y={8} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar name="Dawit Alemu" size={42} />
        <div>
          <div style={{ fontSize: 13.5, color: C.ink2 }}>Organised by Dawit A.</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <Stars value={4.8} size={14} /> <span style={{ fontSize: 12.5, color: C.ink3 }}>4.8</span>
          </div>
        </div>
      </At>
      <At y={66}>
        <Panel style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 13.5, color: C.ink2 }}>Organizer's payment record</span>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>36 of 36 on time</span>
        </Panel>
      </At>
      <At y={136}>
        <PotCard amount="6,000" sub="12 members · every Friday" />
      </At>
      <At y={250}>
        <Line k="Amount due" v="500 birr every Friday" bold />
        <Line k="Starts" v="Friday 7 March" />
        <Line k="Payout order" v="The organiser sets the order" />
        <Line k="Grace period" v="24 hours" />
      </At>
      <At y={440}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>The agreement</div>
        <Panel style={{ fontSize: 13, lineHeight: 1.5, color: C.ink2 }}>
          We are 12 colleagues. Each of us pays 500 birr every Friday, before 6 pm. Each round one member
          receives 6,000 birr. The organiser sets the order and shows it to everyone before the first round. A
          payment more than 24 hours late is marked late.
        </Panel>
      </At>
      <At y={ACCEPT - 46}>
        <div style={{ fontSize: 12.5, color: C.ink3, lineHeight: 1.4 }}>
          By joining you accept the rules and the agreement above.
        </div>
      </At>
      <At y={ACCEPT}>
        <Button style={{ transform: `scale(${pressed(f, 396)})` }}>Accept and join</Button>
      </At>
      <div style={{ height: 1300 }} />
    </Scroll>
  );
}

/** A signature, drawn as one stroke. */
const SIGN =
  'M20 120 C 40 60, 60 50, 64 92 S 80 150, 98 96 S 120 40, 132 98 C 140 130, 150 128, 162 100 C 172 78, 184 78, 186 104 C 188 124, 204 122, 220 96 C 236 72, 250 80, 262 100 C 272 116, 290 112, 318 84';

function Sign({ f }: { f: number }) {
  const draw = interpolate(f, [448, 522], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const codeOpen = f >= 556;
  const code = f >= 600 ? typedAt(SMS, f, 600, 5) : '';
  const signed = f >= 688;
  return (
    <>
      <AppBar title="Sign the agreement" back />
      <At y={60}>
        <div style={{ fontSize: 14, color: C.ink2, lineHeight: 1.4 }}>
          Sign with your finger, the way you sign on paper. Then we send a code to your phone to make sure it
          is you.
        </div>
      </At>
      <At y={130}>
        <div
          style={{
            height: 200,
            borderRadius: 16,
            background: C.surface,
            border: `1px solid ${C.line}`,
            position: 'relative',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 20,
              right: 20,
              bottom: 44,
              borderBottom: '1.5px dashed #B9BDC4',
            }}
          />
          <div style={{ position: 'absolute', left: 20, bottom: 18, fontSize: 12, color: C.ink3 }}>
            Sign inside the box
          </div>
          <svg width="358" height="200" style={{ position: 'absolute', left: 0, top: 0 }}>
            <path
              d={SIGN}
              fill="none"
              stroke={C.ink}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - draw}
            />
          </svg>
        </div>
      </At>
      {!codeOpen ? (
        <At y={350}>
          <Button style={{ transform: `scale(${pressed(f, 548)})`, opacity: draw >= 1 ? 1 : 0.4 }}>
            Send me the code
          </Button>
        </At>
      ) : !signed ? (
        <At y={348}>
          <div style={{ fontSize: 13.5, color: C.ink2, marginBottom: 10, lineHeight: 1.35 }}>
            Type the 6-digit code we sent to your phone. Signing confirms your place in this Ekub.
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>
            Code from the SMS
          </div>
          <CodeBoxes value={code} />
          <div style={{ height: 14 }} />
          <Button style={{ transform: `scale(${pressed(f, 680)})`, opacity: code.length === 6 ? 1 : 0.4 }}>
            Sign and confirm my place
          </Button>
        </At>
      ) : (
        <At y={360} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <DoneTick f={f} at={688} size={64} />
          <div style={{ fontSize: 18, fontWeight: 700, color: C.ink, marginTop: 12 }}>
            Signed. Your place is confirmed.
          </div>
        </At>
      )}
    </>
  );
}
