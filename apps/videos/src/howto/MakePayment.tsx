import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { ease, pop } from '../kit/motion';
import { Amount, Banner, DoneTick, Icon, Line, Pill, Provider } from '../kit/more';
import { Typed } from '../kit/Text';
import { AppBar, Avatar, Button, Panel } from '../kit/ui';
import { C } from '../theme';
import { pressed } from './common';

export const makePayment: HowToSpec = {
  id: 'how-to-make-payment',
  title: ['Make a', 'payment'],
  length: 'Under a minute',
  len: 720,
  steps: [
    { at: 0, title: 'Tap Pay on what is due', note: 'Home shows the next payment, how much, and by when.' },
    {
      at: 130,
      title: 'Choose how to pay',
      note: 'telebirr or CBE Birr, by its logo. Then the number that pays.',
    },
    {
      at: 316,
      title: 'Approve it in your wallet',
      note: 'Finish it in the payment app. This page updates by itself.',
    },
    {
      at: 450,
      title: 'Keep the receipt',
      note: 'It is saved under My payments, with the date and the receipt number.',
    },
    {
      at: 580,
      title: 'Everyone sees you paid',
      note: 'A tick next to your name in the round. Nobody has to chase anyone.',
    },
  ],
  taps: [
    { at: 60, x: 303, y: 228 },
    { at: 90, x: 303, y: 228, press: true },
    { at: 176, x: 195, y: 386, press: true },
    { at: 206, x: 195, y: 472, press: true },
    { at: 300, x: 195, y: 40 + 534, press: true },
    { at: 384, x: 195, y: 76, press: true },
  ],
  done: [446],
  end: {
    line: ['Pay on time.', 'Get a receipt.', 'Earn your stars.'],
    sub: 'Paying on time builds your payment record, which organisers see.',
  },
  screen: (f) => (
    <>
      <Flow
        f={f}
        pages={[
          [0, <Home f={f} />],
          [104, <Pay f={f} />],
          [452, <Receipt f={f} />],
          [574, <Round f={f} />],
        ]}
      />
      <Banner
        f={f}
        from={330}
        to={392}
        title="telebirr · Payment request"
        body="1,000.00 birr to Digital Ekub. Open telebirr to approve."
      />
    </>
  ),
};

function Home({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Good morning, Hanna" />
      <At y={60}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink3, margin: '0 4px 8px' }}>Due next</div>
        <Panel style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name="Family Ekub" square size={44} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.ink }}>Family Ekub</div>
              <div style={{ fontSize: 13, color: C.ink3, marginTop: 2 }}>Round 4 of 8</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 16 }}>
            <div style={{ flex: 1 }}>
              <Amount value="1,000" size={26} />
              <div style={{ fontSize: 13, color: C.ink2, marginTop: 4 }}>Pay before 5 March, 6 pm</div>
            </div>
            <Button kind="sun" style={{ width: 110, height: 46, transform: `scale(${pressed(f, 90)})` }}>
              Pay
            </Button>
          </div>
        </Panel>
      </At>
      <At y={280}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink3, margin: '0 4px 8px' }}>Your Ekubs</div>
        <Panel style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name="Office Friday" square size={40} />
          <div style={{ flex: 1, fontSize: 15, fontWeight: 600, color: C.ink }}>Office Friday</div>
          <Pill tone="good">Paid</Pill>
        </Panel>
      </At>
    </>
  );
}

function Pay({ f }: { f: number }) {
  const picked = f >= 178;
  const started = f >= 304;
  return (
    <>
      <AppBar title="Round 4 contribution" back />
      <At y={56}>
        <Panel style={{ padding: '6px 14px' }}>
          <Line k="Amount due" v="1,000.00 birr" bold />
          <Line k="Due" v="5 March, 6:00 pm" />
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 14 }}>
            <span style={{ color: C.ink3 }}>Status</span>
            {f >= 440 ? (
              <Pill tone="good">Paid</Pill>
            ) : started ? (
              <Pill tone="info">Waiting for telebirr</Pill>
            ) : (
              <Pill tone="gold">Due</Pill>
            )}
          </div>
        </Panel>
      </At>
      {!started ? (
        <>
          <At y={214}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Pay with</div>
            <Provider logo="cbe" name="CBE Birr" on={!picked} />
            <Provider logo="telebirr" name="telebirr" on={picked} />
          </At>
          <At y={384}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 6px' }}>
              Paying account (phone number)
            </div>
            <div
              style={{
                height: 52,
                borderRadius: 12,
                border: `${f >= 206 ? 2 : 1}px solid ${f >= 206 ? C.ink : '#C9CCD2'}`,
                background: C.surface,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '0 12px',
                fontSize: 16,
                color: C.ink,
              }}
            >
              <Icon name="wallet" size={20} />
              {f >= 212 ? (
                <Typed text="0911 234 567" at={212} cps={10} />
              ) : (
                <span style={{ color: C.ink3 }}>09xx xxx xxx</span>
              )}
            </div>
          </At>
          <At y={508}>
            <Button style={{ transform: `scale(${pressed(f, 300)})` }}>Pay with telebirr</Button>
          </At>
        </>
      ) : (
        <At y={214} style={{ opacity: ease(f, 304, 316) }}>
          <Panel style={{ background: C.infoSoft, border: 'none' }}>
            <div style={{ fontSize: 14.5, color: C.ink, lineHeight: 1.45 }}>
              Payment started. Finish it in the payment app; this page updates when it settles.
            </div>
          </Panel>
          {f >= 400 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginTop: 18,
                transform: `scale(${0.9 + 0.1 * pop(f, 400)})`,
              }}
            >
              <DoneTick f={f} at={440} size={30} />
              <span style={{ fontSize: 15, fontWeight: 700, color: f >= 440 ? C.good : C.ink2 }}>
                {f >= 440 ? 'Paid' : 'Approved in telebirr. Confirming…'}
              </span>
            </div>
          )}
        </At>
      )}
    </>
  );
}

function Receipt({ f }: { f: number }) {
  return (
    <>
      <AppBar title="Receipt" back />
      <At y={60} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <DoneTick f={f} at={462} size={60} />
        <div style={{ marginTop: 10 }}>
          <Amount value="1,000.00" size={28} />
        </div>
        <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 4 }}>Family Ekub · Round 4</div>
      </At>
      <At y={196} style={{ opacity: ease(f, 470, 486) }}>
        <Panel style={{ padding: '4px 14px' }}>
          <Line k="Receipt number" v="DE-27-004812" />
          <Line k="Paid on" v="26 Yekatit 2019" />
          <Line k="How you paid" v="telebirr" />
          <Line k="Reference" v="CH47K2M9QX" />
        </Panel>
      </At>
    </>
  );
}

function Round({ f }: { f: number }) {
  const people: Array<[string, boolean, string]> = [
    ['Meron Tadesse', true, 'Paid 1 March'],
    ['Hanna Tesfaye (you)', true, 'Paid today'],
    ['Yonas Bekele', true, 'Paid 2 March'],
    ['Liya Haile', false, 'Not yet'],
    ['Samuel Girma', true, 'Paid 3 March'],
  ];
  return (
    <>
      <AppBar title="Round 4" back />
      <At y={56}>
        <Panel>
          <div style={{ fontSize: 13.5, color: C.ink2 }}>The pot goes to Meron T.</div>
          <div style={{ marginTop: 4 }}>
            <Amount value="7,000" size={24} />{' '}
            <span style={{ fontSize: 13, color: C.ink3 }}>collected of 8,000</span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: C.sunken, marginTop: 10 }}>
            <div
              style={{
                width: `${(6 + ease(f, 590, 610)) * 12.5}%`,
                height: '100%',
                borderRadius: 3,
                background: C.ink,
              }}
            />
          </div>
        </Panel>
      </At>
      <At y={182}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 6 }}>Who has paid</div>
        <Panel style={{ padding: 0, overflow: 'hidden' }}>
          {people.map(([name, paid, sub]) => {
            const you = name.includes('(you)');
            return (
              <div
                key={name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderBottom: `1px solid ${C.line}`,
                  background: you ? C.goldSoft : C.surface,
                }}
              >
                <Avatar name={name} size={34} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 600, color: C.ink }}>{name}</div>
                  <div style={{ fontSize: 12.5, color: C.ink3 }}>{sub}</div>
                </div>
                {paid ? (
                  you ? (
                    <DoneTick f={f} at={600} size={26} />
                  ) : (
                    <DoneTick f={f} at={0} size={26} />
                  )
                ) : (
                  <Pill>Not yet</Pill>
                )}
              </div>
            );
          })}
        </Panel>
      </At>
    </>
  );
}
