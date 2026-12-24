import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { pop } from '../kit/motion';
import { Snack } from '../kit/more';
import { Typed } from '../kit/Text';
import { Button, Field, Panel } from '../kit/ui';
import { C } from '../theme';
import { inScroll, PROFILE_ROW, pressed, ProfileTab, Scroll, scrollAt } from './common';

const STOPS: Array<[number, number]> = [
  [380, 330],
  [600, 560],
];
/** Content y of each field's box centre. */
const Y = {
  first: 98,
  father: 180,
  grand: 262,
  shown: 344,
  birth: 430,
  region: 558,
  city: 640,
  sub: 722,
  woreda: 804,
  save: 886,
};
const at = (f: number, y: number) => inScroll(y, scrollAt(f, STOPS));

export const completeProfile: HowToSpec = {
  id: 'how-to-complete-profile',
  title: ['Complete', 'your profile'],
  length: 'About 1 minute',
  len: 740,
  steps: [
    {
      at: 0,
      title: 'Open Profile, then Your details',
      note: 'Profile is the last tab at the bottom of the app.',
    },
    {
      at: 130,
      title: 'Write your name as on your ID',
      note: 'The ID check compares it with your document, so write it exactly.',
    },
    {
      at: 380,
      title: 'Add your birth date and address',
      note: 'Region, city, sub-city and woreda. Kebele too, if you know it.',
    },
    { at: 600, title: 'Save', note: 'Next: the ID check. It uses what you wrote here.' },
  ],
  taps: [
    { at: 40, x: 200, y: PROFILE_ROW.details },
    { at: 70, x: 200, y: PROFILE_ROW.details, press: true },
    { at: 140, x: 200, y: at(140, Y.first), press: true },
    { at: 196, x: 200, y: at(196, Y.father), press: true },
    { at: 246, x: 200, y: at(246, Y.grand), press: true },
    { at: 300, x: 200, y: at(300, Y.shown), press: true },
    { at: 410, x: 200, y: at(410, Y.birth), press: true },
    { at: 450, x: 200, y: at(450, Y.region), press: true },
    { at: 500, x: 200, y: at(500, Y.city), press: true },
    { at: 545, x: 200, y: at(545, Y.sub), press: true },
    { at: 575, x: 200, y: at(575, Y.woreda), press: true },
    { at: 640, x: 195, y: at(640, Y.save), press: true },
  ],
  done: [652],
  end: {
    line: ['Written once.', 'Checked once.', 'Ready to join.'],
    sub: 'Use the name on your ID, so the ID check goes through first time.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <ProfileTab f={f} pressAt={70} press="Your details" />],
          [84, <Details f={f} />],
        ]}
      />
      <Snack f={f} from={650} to={730} text="Saved." y={470} />
    </>
  ),
};

function Details({ f }: { f: number }) {
  const focus = (from: number, to: number) => f >= from && f < to;
  const dob = pop(f, 418, 170, 16);
  return (
    <Scroll f={f} stops={STOPS} title="Your details">
      <At y={6}>
        <div style={{ fontSize: 17, fontWeight: 700, color: C.ink }}>Your name</div>
        <div style={{ fontSize: 13, color: C.ink3, marginTop: 2 }}>Write it as it is on your ID.</div>
      </At>
      <At y={Y.first - 46}>
        <Field label="First name" focused={focus(140, 196)}>
          {f >= 146 ? <Typed text="Hanna" at={146} cps={9} /> : null}
        </Field>
      </At>
      <At y={Y.father - 46}>
        <Field label="Father's name" focused={focus(196, 246)}>
          {f >= 202 ? <Typed text="Tesfaye" at={202} cps={10} /> : null}
        </Field>
      </At>
      <At y={Y.grand - 46}>
        <Field label="Grandfather's name (optional)" focused={focus(246, 300)}>
          {f >= 252 ? <Typed text="Bekele" at={252} cps={10} /> : null}
        </Field>
      </At>
      <At y={Y.shown - 46}>
        <Field
          label="Name others see"
          hint={'Like "Abebe K." Leave empty to use your first name.'}
          focused={focus(300, 380)}
        >
          {f >= 306 ? <Typed text="Hanna T." at={306} cps={8} /> : null}
        </Field>
      </At>
      <At y={Y.birth - 30}>
        <Panel
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '0 14px',
            height: 60,
            transform: `scale(${pressed(f, 410)})`,
          }}
        >
          <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: C.ink }}>Date of birth</span>
          {f < 418 ? (
            <span style={{ fontSize: 14, color: C.ink3 }}>Not set</span>
          ) : (
            <span
              style={{ fontSize: 15, fontWeight: 600, color: C.ink, transform: `scale(${0.8 + 0.2 * dob})` }}
            >
              12 March 1995
            </span>
          )}
        </Panel>
      </At>
      <At y={478}>
        <div style={{ fontSize: 17, fontWeight: 700, color: C.ink }}>Address</div>
      </At>
      <At y={Y.region - 46}>
        <Field label="Region" focused={focus(450, 500)}>
          {f >= 456 ? <Typed text="Addis Ababa" at={456} cps={14} /> : null}
        </Field>
      </At>
      <At y={Y.city - 46}>
        <Field label="City" focused={focus(500, 545)}>
          {f >= 506 ? <Typed text="Addis Ababa" at={506} cps={14} /> : null}
        </Field>
      </At>
      <At y={Y.sub - 46}>
        <Field label="Sub-city" focused={focus(545, 575)}>
          {f >= 551 ? <Typed text="Bole" at={551} cps={10} /> : null}
        </Field>
      </At>
      <At y={Y.woreda - 46}>
        <Field label="Woreda" focused={focus(575, 640)}>
          {f >= 580 ? <Typed text="03" at={580} cps={8} /> : null}
        </Field>
      </At>
      <At y={Y.save - 26}>
        <Button style={{ transform: `scale(${pressed(f, 640)})` }}>Save</Button>
      </At>
      <div style={{ height: 1400 }} />
    </Scroll>
  );
}
