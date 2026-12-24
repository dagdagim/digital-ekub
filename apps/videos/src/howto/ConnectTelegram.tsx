import { Mark } from '../kit/Cards';
import { At, Flow, type HowToSpec } from '../kit/HowTo';
import { ease, pop } from '../kit/motion';
import { DoneTick, Icon, Pill } from '../kit/more';
import { AppBar, Button, Panel } from '../kit/ui';
import { C } from '../theme';
import { PROFILE_ROW, pressed, ProfileTab } from './common';

const TG = 186;
const BACK = 352;
const TG_BLUE = '#2AABEE';

export const connectTelegram: HowToSpec = {
  id: 'how-to-connect-telegram',
  title: ['Connect', 'Telegram'],
  length: 'Under a minute',
  len: 560,
  steps: [
    {
      at: 0,
      title: 'Open Profile, then Telegram',
      note: 'Reminders and draw results, in the app you already use.',
    },
    { at: 120, title: 'Tap Connect Telegram', note: 'Telegram opens on our bot, with a one-time link.' },
    { at: 200, title: 'Tap Start', note: 'The link works once, and only for your account.' },
    { at: 352, title: 'Check in the app', note: 'Back in Digital Ekub, tap "I tapped Start: check". Done.' },
  ],
  taps: [
    { at: 40, x: 200, y: PROFILE_ROW.telegram },
    { at: 62, x: 200, y: PROFILE_ROW.telegram, press: true },
    { at: 170, x: 195, y: 439, press: true },
    { at: 256, x: 195, y: 605, press: true },
    { at: 396, x: 195, y: 436, press: true },
  ],
  done: [300, 408],
  end: {
    line: ['Reminders', 'where you', 'already chat.'],
    sub: 'Send a payment screenshot to the bot, and it goes to the same check as the app.',
  },
  screen: (f) => (
    <Flow
      f={f}
      pages={[
        [0, <ProfileTab f={f} pressAt={62} press="Telegram" />],
        [74, <Bot f={f} />],
        [TG, <Chat f={f} />],
        [BACK, <Bot f={f} />],
      ]}
    />
  ),
};

function Bot({ f }: { f: number }) {
  const back = f >= BACK;
  const linked = f >= 404;
  return (
    <>
      <AppBar title="Telegram bot" back />
      <At y={58}>
        <div style={{ fontSize: 20, fontWeight: 700, color: C.ink }}>
          Reminders and draw results in Telegram
        </div>
      </At>
      <At y={120}>
        {[
          'Payment reminders the day before and on the due day',
          'Draw results and live draw notices',
          'Send your payment screenshot in the chat; it goes to the same review as an upload in the app',
        ].map((t) => (
          <div key={t} style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <Icon name="check" size={18} color={C.good} stroke={2.4} />
            <span style={{ fontSize: 14, color: C.ink2, lineHeight: 1.4 }}>{t}</span>
          </div>
        ))}
      </At>
      <At y={290}>
        {linked ? (
          <Panel style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <DoneTick f={f} at={404} size={40} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.good }}>Telegram is linked</div>
              <div style={{ fontSize: 13, color: C.ink3, marginTop: 2 }}>Linked since 24 December</div>
            </div>
          </Panel>
        ) : back ? (
          <>
            <Panel
              style={{
                background: C.infoSoft,
                border: 'none',
                fontSize: 13.5,
                color: C.ink,
                lineHeight: 1.4,
              }}
            >
              In Telegram, tap Start. The link works once, until 7:15 pm.
            </Panel>
            <div style={{ height: 14 }} />
            <Button style={{ transform: `scale(${pressed(f, 396)})` }}>I tapped Start: check</Button>
          </>
        ) : (
          <>
            <Pill>Telegram is not linked</Pill>
            <div style={{ height: 58 }} />
            <Button style={{ background: TG_BLUE, transform: `scale(${pressed(f, 170)})` }}>
              Connect Telegram
            </Button>
          </>
        )}
      </At>
      {!linked && (
        <At y={470} style={{ fontSize: 12.5, color: C.ink3, lineHeight: 1.4 }}>
          The link carries a one-time code made for your account only. Don't forward it to anyone.
        </At>
      )}
    </>
  );
}

/** A Telegram chat with the bot (drawn simply, not a copy of Telegram's screens). */
function Chat({ f }: { f: number }) {
  const started = f >= 258;
  const reply = f >= 282;
  const bubble = (text: string, mine: boolean, at: number) => (
    <div
      style={{
        display: 'flex',
        justifyContent: mine ? 'flex-end' : 'flex-start',
        marginBottom: 8,
        transform: `translateY(${(1 - pop(f, at, 200, 18)) * 16}px)`,
        opacity: ease(f, at, at + 6),
      }}
    >
      <div
        style={{
          maxWidth: 290,
          background: mine ? '#E1F7D0' : '#fff',
          borderRadius: 14,
          padding: '9px 12px',
          fontSize: 14,
          color: '#111',
          lineHeight: 1.4,
          boxShadow: '0 1px 1px rgba(0,0,0,0.08)',
        }}
      >
        {text}
      </div>
    </div>
  );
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
          borderBottom: '1px solid #D5DCE2',
        }}
      >
        <span style={{ fontSize: 20, color: TG_BLUE }}>←</span>
        <span
          style={{
            borderRadius: '50%',
            overflow: 'hidden',
            width: 38,
            height: 38,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Mark size={38} turn={0} />
        </span>
        <div>
          <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111' }}>Digital Ekub</div>
          <div style={{ fontSize: 12.5, color: '#7A8691' }}>bot</div>
        </div>
      </div>
      <div style={{ padding: '14px 12px' }}>
        {bubble(
          'Digital Ekub sends payment reminders, draw results and live draw notices, and takes payment screenshots.',
          false,
          TG + 14,
        )}
        {started && bubble('/start', true, 258)}
        {reply &&
          bubble(
            'Linked to your Digital Ekub account, Hanna. You will get payment reminders and draw results here.',
            false,
            282,
          )}
      </div>
      {!started && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 530,
            height: 70,
            background: '#fff',
            display: 'grid',
            placeItems: 'center',
            borderTop: '1px solid #D5DCE2',
          }}
        >
          <span
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: TG_BLUE,
              letterSpacing: 1,
              transform: `scale(${pressed(f, 256)})`,
            }}
          >
            START
          </span>
        </div>
      )}
    </div>
  );
}
