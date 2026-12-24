import { At, Flow, type HowToSpec, sy } from '../kit/HowTo';
import { Banner, Check, CodeBoxes, DoneTick, Lead, Row, typedAt } from '../kit/more';
import { Typed } from '../kit/Text';
import { AppBar, Button, Field, Panel } from '../kit/ui';
import { C } from '../theme';

const CODE = '482913';

export const createAccount: HowToSpec = {
  id: 'how-to-create-account',
  title: ['Create', 'an account'],
  length: 'About 1 minute',
  len: 780,
  steps: [
    {
      at: 0,
      title: 'Enter your phone number',
      note: 'An Ethiopian mobile number. We send it a code to check it is yours.',
    },
    { at: 150, title: 'Accept and continue', note: 'Read the terms, tick the box, then tap Continue.' },
    {
      at: 250,
      title: 'Type the SMS code',
      note: 'Six digits, sent to that number. It comes in a few seconds.',
    },
    {
      at: 430,
      title: 'Choose a PIN',
      note: 'Six digits only you know. You sign in with it and confirm payments with it.',
    },
    { at: 640, title: "You're in", note: 'Next: complete your profile and check your ID.' },
  ],
  taps: [
    { at: 20, x: 195, y: sy(216) },
    { at: 26, x: 195, y: sy(216), press: true },
    { at: 196, x: 27, y: sy(273), press: true },
    { at: 232, x: 195, y: sy(356), press: true },
    { at: 300, x: 230, y: sy(219) },
    { at: 408, x: 195, y: sy(296), press: true },
    { at: 450, x: 195, y: sy(217), press: true },
    { at: 540, x: 195, y: sy(311), press: true },
    { at: 616, x: 195, y: sy(396), press: true },
  ],
  done: [652],
  end: {
    line: ['One number.', 'One PIN.', 'Your account.'],
    sub: 'Keep your PIN to yourself. Digital Ekub never asks for it by phone.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <Phone f={f} />],
          [244, <Code f={f} />],
          [424, <Pin f={f} />],
          [632, <Welcome f={f} />],
        ]}
      />
      <Banner
        f={f}
        from={276}
        to={360}
        title="Messages · Digital Ekub"
        body={`Your Digital Ekub code is ${CODE}. Do not share it.`}
      />
    </>
  ),
};

function Phone({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Create an account" back />
      <At y={64}>
        <Lead
          title="Start with your phone number"
          body="We send a code by SMS to check the number is yours. It takes three short steps."
        />
      </At>
      <At y={170}>
        <Field label="Phone number" focused={f >= 26 && f < 196}>
          {f >= 32 ? (
            <Typed text="0911 234 567" at={32} cps={9} />
          ) : (
            <span style={{ color: C.ink3 }}>09xx xxx xxx</span>
          )}
        </Field>
      </At>
      <At y={262}>
        <Check on={f >= 198} label="I accept the terms of service and the privacy notice" />
      </At>
      <At y={330}>
        <Button
          style={{ transform: `scale(${f >= 232 && f < 242 ? 0.96 : 1})`, opacity: f >= 198 ? 1 : 0.4 }}
        >
          Continue
        </Button>
      </At>
    </>
  );
}

function Code({ f }: { f: number }) {
  const typed = f >= 372 ? typedAt(CODE, f, 372, 4) : '';
  return (
    <>
      <AppBar title="Create an account" back />
      <At y={64}>
        <Lead title="We sent a 6-digit code by SMS." body="To 0911 234 567. It arrives in a few seconds." />
      </At>
      <At y={170}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>SMS code</div>
        <CodeBoxes value={typed} />
      </At>
      <At y={270}>
        <Button
          style={{
            transform: `scale(${f >= 408 && f < 418 ? 0.96 : 1})`,
            opacity: typed.length === 6 ? 1 : 0.4,
          }}
        >
          Verify
        </Button>
      </At>
    </>
  );
}

function Pin({ f }: { f: number }) {
  const first = f >= 456 ? typedAt('••••••', f, 456, 5) : '';
  const second = f >= 546 ? typedAt('••••••', f, 546, 5) : '';
  return (
    <>
      <AppBar title="Create an account" back />
      <At y={64}>
        <Lead
          title="Then choose a PIN"
          body="Six digits that only you know. You use it to sign in and to confirm payments."
        />
      </At>
      <At y={168}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>
          Choose a 6-digit PIN
        </div>
        <CodeBoxes value={first} hidden focused={f < 540} />
      </At>
      <At y={262}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>
          Repeat the PIN
        </div>
        <CodeBoxes value={second} hidden focused={f >= 540} />
      </At>
      <At y={370}>
        <Button
          style={{
            transform: `scale(${f >= 616 && f < 626 ? 0.96 : 1})`,
            opacity: second.length === 6 ? 1 : 0.4,
          }}
        >
          Save PIN
        </Button>
      </At>
    </>
  );
}

function Welcome({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Digital Ekub" />
      <At
        y={70}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}
      >
        <DoneTick f={f} at={648} size={72} />
        <div style={{ fontSize: 22, fontWeight: 700, color: C.ink, marginTop: 14 }}>
          Your account is ready
        </div>
        <div style={{ fontSize: 14.5, color: C.ink2, marginTop: 6, lineHeight: 1.4, maxWidth: 300 }}>
          Two short things before you join an Ekub:
        </div>
      </At>
      <At y={250} style={{ opacity: Math.min(1, Math.max(0, (f - 664) / 12)) }}>
        <Panel style={{ padding: 0, overflow: 'hidden' }}>
          <Row icon="person" title="Your details" sub="Your name as on your ID" />
          <Row icon="id" title="ID check" sub="A photo of your ID and your face" />
        </Panel>
      </At>
    </>
  );
}
