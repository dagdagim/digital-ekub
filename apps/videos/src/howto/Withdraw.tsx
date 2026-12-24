import { Img, staticFile } from 'remotion';
import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { ease, pop } from '../kit/motion';
import { Banner, DoneTick, Icon, Line, Pill, Provider, Sheet, Snack, Toggle } from '../kit/more';
import { Typed } from '../kit/Text';
import { AppBar, Button, Field, Panel, PotCard } from '../kit/ui';
import { C } from '../theme';
import { PROFILE_ROW, pressed, ProfileTab } from './common';

const SHEET = 150;
const FORM = 214;
const ADDED = 412;
const PAYOUT = 520;

export const withdraw: HowToSpec = {
  id: 'how-to-withdraw',
  title: ['Withdraw', 'your pot'],
  length: 'About 1 minute',
  len: 720,
  steps: [
    {
      at: 0,
      title: 'Open Payout accounts',
      note: 'In Profile. This is where we send your pot when it is your turn.',
    },
    {
      at: 140,
      title: 'Pick your wallet or bank',
      note: 'By its logo: telebirr, CBE Birr, or a bank account.',
    },
    { at: 214, title: 'Add the number and the name', note: 'The name as the wallet or bank shows it.' },
    { at: 412, title: 'We check the name', note: 'It has to match your ID. Then your pots go there.' },
    {
      at: 500,
      title: 'On your turn, confirm it arrived',
      note: 'Check your wallet, then tap "I received the payout".',
    },
  ],
  taps: [
    { at: 40, x: 200, y: PROFILE_ROW.payout },
    { at: 60, x: 200, y: PROFILE_ROW.payout, press: true },
    { at: 132, x: 195, y: 323, press: true },
    { at: 196, x: 195, y: 386, press: true },
    { at: 236, x: 195, y: 364, press: true },
    { at: 296, x: 195, y: 446, press: true },
    { at: 360, x: 345, y: 525, press: true },
    { at: 396, x: 195, y: 584, press: true },
    { at: 508, x: 195, y: 78, press: true },
    { at: 556, x: 310, y: 600 },
    { at: 630, x: 195, y: 40 + 446, press: true },
  ],
  done: [460, 640],
  end: {
    line: ['Your turn.', 'Your pot.', 'Your wallet.'],
    sub: 'If it does not arrive, tap "I did not receive it" and we look into it.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <ProfileTab f={f} pressAt={60} press="Payout accounts" />],
          [72, <Accounts f={f} />],
          [PAYOUT, <Payout f={f} />],
        ]}
      />
      <Sheet p={pop(f, SHEET, 140, 20) * (1 - ease(f, ADDED - 8, ADDED + 6))} top={200}>
        {f < FORM ? <Choose f={f} /> : <AddForm f={f} />}
      </Sheet>
      <Banner
        f={f}
        from={480}
        to={514}
        title="Your turn · Merkato Traders"
        body="Your pot of 10,000 birr is on its way to telebirr 0911 234 567."
      />
      <Snack f={f} from={642} to={712} text="Thank you. Everyone sees the pot arrived." y={540} />
    </>
  ),
};

function Accounts({ f }: { f: number }) {
  const added = f >= ADDED;
  return (
    <>
      <AppBar title="Payout accounts" back />
      <At y={58}>
        <div style={{ fontSize: 14, color: C.ink2 }}>Where we send your pot when it is your turn.</div>
      </At>
      {!added ? (
        <At y={100}>
          <Panel style={{ textAlign: 'center', padding: '22px 16px' }}>
            <Icon name="wallet" size={30} />
            <div style={{ fontSize: 16, fontWeight: 700, color: C.ink, marginTop: 8 }}>No accounts yet</div>
            <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 4, lineHeight: 1.4 }}>
              Add telebirr, CBE Birr or a bank account to receive your pot.
            </div>
          </Panel>
          <div style={{ height: 14 }} />
          <Button style={{ transform: `scale(${pressed(f, 132)})` }}>Add an account</Button>
        </At>
      ) : (
        <At y={100} style={{ transform: `translateY(${(1 - pop(f, ADDED + 4)) * 24}px)` }}>
          <Panel>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Img
                src={staticFile('logos/telebirr.png')}
                style={{ width: 42, height: 42, borderRadius: 10 }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: C.ink }}>telebirr</div>
                <div style={{ fontSize: 13, color: C.ink3, marginTop: 1 }}>0911 234 567 · Hanna Tesfaye</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <Pill tone="gold">Receives your pots</Pill>
              {f >= 456 ? <Pill tone="good">Name checked</Pill> : <Pill>Checking the name</Pill>}
            </div>
          </Panel>
        </At>
      )}
    </>
  );
}

function Choose({ f }: { f: number }) {
  return (
    <div>
      <div style={{ fontSize: 19, fontWeight: 700, color: C.ink }}>Add an account</div>
      <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 4 }}>Choose where the money goes.</div>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.ink3, margin: '14px 2px 8px' }}>
        Mobile wallets
      </div>
      <div style={{ transform: `scale(${pressed(f, 196)})` }}>
        <Provider logo="telebirr" name="telebirr" on={f >= 198} />
      </div>
      <Provider logo="cbe" name="CBE Birr" />
      <div style={{ fontSize: 13, fontWeight: 700, color: C.ink3, margin: '10px 2px 8px' }}>Banks</div>
      <Provider name="Commercial Bank of Ethiopia" />
    </div>
  );
}

function AddForm({ f }: { f: number }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Img src={staticFile('logos/telebirr.png')} style={{ width: 34, height: 34, borderRadius: 8 }} />
        <span style={{ fontSize: 19, fontWeight: 700, color: C.ink }}>telebirr</span>
      </div>
      <div style={{ height: 14 }} />
      <Field label="Wallet phone number" focused={f >= 236 && f < 296}>
        {f >= 242 ? (
          <Typed text="0911 234 567" at={242} cps={10} />
        ) : (
          <span style={{ color: C.ink3 }}>09xx xxx xxx</span>
        )}
      </Field>
      <Field label="Name on the account" hint="As the wallet or bank shows it" focused={f >= 296 && f < 360}>
        {f >= 302 ? <Typed text="Hanna Tesfaye" at={302} cps={11} /> : null}
      </Field>
      <div style={{ height: 8 }} />
      <Toggle on={f >= 362} label="Send my pots here" />
      <div style={{ height: 18 }} />
      <Button style={{ transform: `scale(${pressed(f, 396)})` }}>Add account</Button>
    </div>
  );
}

function Payout({ f }: { f: number }) {
  const received = f >= 634;
  return (
    <>
      <AppBar title="Round 4 payout" back />
      <At y={56}>
        <PotCard amount="10,000" sub="Merkato Traders · your turn" />
      </At>
      <At y={170}>
        <Panel style={{ padding: '4px 14px' }}>
          <Line k="Recipient" v="Hanna T." />
          <Line k="Sent to" v="telebirr 0911 234 567" />
          <Line k="Date" v="5 April" />
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 14 }}>
            <span style={{ color: C.ink3 }}>Status</span>
            {received ? <Pill tone="good">Received</Pill> : <Pill tone="info">Sent</Pill>}
          </div>
        </Panel>
      </At>
      <At y={420}>
        {received ? (
          <div
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52 }}
          >
            <DoneTick f={f} at={636} size={34} />
            <span style={{ fontSize: 16, fontWeight: 700, color: C.good }}>You confirmed it arrived</span>
          </div>
        ) : (
          <>
            <Button style={{ transform: `scale(${pressed(f, 630)})` }}>I received the payout</Button>
            <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 600, color: C.ink2, marginTop: 14 }}>
              I did not receive it
            </div>
          </>
        )}
      </At>
    </>
  );
}
