import { At, type HowToSpec } from '../kit/HowTo';
import { ease, pop } from '../kit/motion';
import { DoneTick, Icon, Pill } from '../kit/more';
import { Typed } from '../kit/Text';
import { Button, Chip, Field, Option, Panel } from '../kit/ui';
import { C } from '../theme';
import { IdCard, inScroll, pressed, Scroll, scrollAt } from './common';

const STOPS: Array<[number, number]> = [
  [140, 132],
  [280, 312],
  [520, 572],
];
/** Content y of what gets tapped. */
const Y = { full: 247, fan: 410, front: 537, back: 537, face: 747, send: 818 };
const at = (f: number, y: number) => inScroll(y, scrollAt(f, STOPS));

/** The two camera moments (ID front, ID back) and the face check, as [open, shutter, close]. */
const FRONT = [290, 330, 346] as const;
const BACK = [392, 426, 442] as const;
const FACE = [556, 700, 712] as const;

export const passKyc: HowToSpec = {
  id: 'how-to-pass-kyc',
  title: ['Pass the', 'ID check'],
  length: 'About 1 minute',
  len: 880,
  steps: [
    {
      at: 0,
      title: 'Choose the full check',
      note: 'Basic lets you join private Ekubs. Full opens every kind of Ekub.',
    },
    { at: 140, title: 'Type your Fayda number', note: 'The 16 digits printed on your Fayda card.' },
    { at: 280, title: 'Photograph both sides', note: 'Flat, in good light, all four corners showing.' },
    {
      at: 520,
      title: 'Do the live face check',
      note: 'Follow the moves on screen. It shows it is really you, not a photo.',
    },
    {
      at: 720,
      title: 'Send it for checking',
      note: 'Usually within a day. We send you a message when it is done.',
    },
  ],
  taps: [
    { at: 40, x: 200, y: at(40, Y.full) },
    { at: 60, x: 200, y: at(60, Y.full), press: true },
    { at: 150, x: 200, y: at(150, Y.fan), press: true },
    { at: 288, x: 100, y: at(288, Y.front), press: true },
    { at: FRONT[1], x: 195, y: 560, press: true },
    { at: 390, x: 290, y: at(390, Y.back), press: true },
    { at: BACK[1], x: 195, y: 560, press: true },
    { at: 548, x: 195, y: at(548, Y.face), press: true },
    { at: 750, x: 195, y: at(750, Y.send), press: true },
  ],
  done: [FACE[1] - 6, 760],
  end: {
    line: ['Your ID,', 'checked once.', 'Every Ekub open.'],
    sub: 'Only our ID team sees your photos. They go to us encrypted.',
  },
  screen: (f) => (
    <>
      <Form f={f} />
      <Camera f={f} times={FRONT} side="Front of the ID" />
      <Camera f={f} times={BACK} side="Back of the ID" />
      <FaceCheck f={f} />
    </>
  ),
};

function Form({ f }: { f: number }) {
  const full = f >= 62;
  const sent = f >= 754;
  return (
    <Scroll f={f} stops={STOPS} title="ID check">
      <At y={8}>
        <Panel>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: C.ink, flex: 1 }}>Your level</span>
            {sent ? <Pill tone="info">Being checked</Pill> : <Pill>Phone only</Pill>}
          </div>
          <div style={{ fontSize: 13.5, color: C.ink2, marginTop: 6, lineHeight: 1.4 }}>
            {sent
              ? 'We are checking your ID. Usually within a day.'
              : 'Only your phone is checked. Send your ID to join an Ekub.'}
          </div>
        </Panel>
      </At>
      <At y={116}>
        <div style={{ fontSize: 17, fontWeight: 700, color: C.ink }}>Send your ID</div>
      </At>
      <At y={146}>
        <Option title="Basic ID check" body="Join and run private Ekubs." on={!full} />
        <Option title="Full ID check" body="Join and run every kind of Ekub." on={full} />
      </At>
      <At y={294}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.ink2, margin: '0 2px 8px' }}>
          Which document?
        </div>
        <div style={{ whiteSpace: 'nowrap' }}>
          <Chip label="Fayda national ID" on />
          <Chip label="Kebele ID" />
          <Chip label="Passport" />
        </div>
      </At>
      <At y={Y.fan - 46}>
        <Field
          label="Fayda number (FAN)"
          hint="The 16 digits printed on your Fayda card."
          focused={f >= 150 && f < 288}
        >
          {f >= 158 ? <Typed text="6143 2870 5591 2046" at={158} cps={13} /> : null}
        </Field>
      </At>
      <At y={464} style={{ display: 'flex', gap: 12 }}>
        <PhotoSlot
          label="Front of the ID"
          done={f >= FRONT[2]}
          f={f}
          readyAt={FRONT[2] + 18}
          press={pressed(f, 288)}
        />
        <PhotoSlot
          label="Back of the ID"
          done={f >= BACK[2]}
          f={f}
          readyAt={BACK[2] + 18}
          press={pressed(f, 390)}
        />
      </At>
      <At y={632}>
        <Panel>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="face" size={22} />
            <span style={{ fontSize: 15, fontWeight: 700, color: C.ink, flex: 1 }}>Live face check</span>
            {f >= FACE[2] && <Pill tone="good">Face check done</Pill>}
          </div>
          <div style={{ fontSize: 13, color: C.ink2, margin: '6px 0 12px', lineHeight: 1.4 }}>
            Your camera follows your face while you do a few simple moves. It shows us it is really you.
          </div>
          <Button kind="outline" style={{ transform: `scale(${pressed(f, 548)})`, height: 46 }}>
            {f >= FACE[2] ? 'Do it again' : 'Start the face check'}
          </Button>
        </Panel>
      </At>
      <At y={Y.send - 26}>
        <Button style={{ transform: `scale(${pressed(f, 750)})`, opacity: f >= FACE[2] ? 1 : 0.4 }}>
          Send for checking
        </Button>
      </At>
      <At y={Y.send + 50} style={{ textAlign: 'center', opacity: ease(f, 756, 770) }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            color: C.good,
            fontWeight: 700,
          }}
        >
          <DoneTick f={f} at={756} size={26} /> Sent. We will let you know.
        </div>
      </At>
      <div style={{ height: 1300 }} />
    </Scroll>
  );
}

function PhotoSlot({
  label,
  done,
  f,
  readyAt,
  press,
}: {
  label: string;
  done: boolean;
  f: number;
  readyAt: number;
  press: number;
}) {
  return (
    <div style={{ flex: 1, transform: `scale(${press})` }}>
      <div
        style={{
          height: 128,
          borderRadius: 14,
          border: done ? `1px solid ${C.line}` : '1.5px dashed #9AA0A9',
          background: C.surface,
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
        }}
      >
        {done ? (
          <IdCard w={140} />
        ) : (
          <div style={{ textAlign: 'center', color: C.ink2, fontSize: 13, fontWeight: 600 }}>
            <Icon name="camera" size={26} />
            <div style={{ marginTop: 4 }}>Take photo</div>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: C.ink2, flex: 1 }}>{label}</span>
        {done &&
          (f >= readyAt ? (
            <Pill tone="good" style={{ fontSize: 11 }}>
              Ready
            </Pill>
          ) : (
            <Pill style={{ fontSize: 11 }}>Checking…</Pill>
          ))}
      </div>
    </div>
  );
}

/** The camera: the card slides into the frame, the shutter, a flash. */
function Camera({ f, times, side }: { f: number; times: readonly [number, number, number]; side: string }) {
  const [open, shutter, close] = times;
  if (f < open || f > close + 14) return null;
  const p = ease(f, open, open + 12) * (1 - ease(f, close, close + 12));
  const card = ease(f, open + 6, shutter - 6);
  const flash = f >= shutter && f < shutter + 8 ? 1 - (f - shutter) / 8 : 0;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#101114', opacity: p, zIndex: 10 }}>
      <div
        style={{
          position: 'absolute',
          top: 30,
          left: 0,
          right: 0,
          textAlign: 'center',
          color: '#fff',
          fontSize: 16,
          fontWeight: 700,
        }}
      >
        {side}
      </div>
      <div
        style={{
          position: 'absolute',
          top: 60,
          left: 0,
          right: 0,
          textAlign: 'center',
          color: 'rgba(255,255,255,0.75)',
          fontSize: 13,
        }}
      >
        Flat, in good light, all four corners showing.
      </div>
      <div
        style={{
          position: 'absolute',
          left: 30,
          top: 150,
          width: 330,
          height: 210,
          borderRadius: 16,
          border: '2px solid rgba(255,255,255,0.85)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 40,
          top: 160,
          transform: `translate(${(1 - card) * 60}px, ${(1 - card) * 90}px) rotate(${(1 - card) * -8}deg)`,
          opacity: 0.4 + 0.6 * card,
        }}
      >
        <IdCard w={310} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 160,
          top: 480,
          width: 70,
          height: 70,
          borderRadius: '50%',
          border: '4px solid #fff',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: '50%',
            background: '#fff',
            transform: `scale(${pressed(f, shutter)})`,
          }}
        />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: flash }} />
    </div>
  );
}

/** The live face check: the oval, a few moves, then done. */
function FaceCheck({ f }: { f: number }) {
  const [open, finish, close] = FACE;
  if (f < open || f > close + 14) return null;
  const p = ease(f, open, open + 12) * (1 - ease(f, close, close + 12));
  const moves = [
    [open + 10, 'Put your face inside the oval'],
    [open + 40, 'Turn your head to the left'],
    [open + 82, 'Blink your eyes'],
    [open + 112, 'Hold still for a moment'],
  ] as const;
  let hint: string = moves[0][1];
  let k = 0;
  moves.forEach(([t, text], i) => {
    if (f >= t) {
      hint = text;
      k = i;
    }
  });
  const turn = ease(f, open + 44, open + 60) * (1 - ease(f, open + 70, open + 82));
  const blink = f >= open + 90 && f < open + 96;
  const progress = Math.min(3, k);
  const done = f >= finish - 6;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#101114', opacity: p, zIndex: 10 }}>
      <div
        style={{
          position: 'absolute',
          top: 24,
          left: 0,
          right: 0,
          textAlign: 'center',
          color: '#fff',
          fontSize: 16,
          fontWeight: 700,
        }}
      >
        Live face check · {done ? 3 : progress} of 3
      </div>
      <div
        style={{
          position: 'absolute',
          left: 85,
          top: 80,
          width: 220,
          height: 290,
          borderRadius: '50%',
          border: `4px solid ${done ? '#8FDCAE' : C.sun}`,
          overflow: 'hidden',
          background: '#2A2C31',
        }}
      >
        {/* A head and shoulders in shadow: someone in front of the camera, no real face. */}
        <div
          style={{
            position: 'absolute',
            left: 50 - turn * 26,
            top: 52,
            width: 120 - turn * 14,
            height: 150,
            borderRadius: '50%',
            background: '#7A6152',
          }}
        >
          {!blink && (
            <>
              <span
                style={{
                  position: 'absolute',
                  left: 32 - turn * 10,
                  top: 62,
                  width: 10,
                  height: 6,
                  borderRadius: 3,
                  background: '#2A1D16',
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  left: 74 - turn * 14,
                  top: 62,
                  width: 10,
                  height: 6,
                  borderRadius: 3,
                  background: '#2A1D16',
                }}
              />
            </>
          )}
          <span
            style={{
              position: 'absolute',
              left: 44 - turn * 12,
              top: 108,
              width: 30,
              height: 6,
              borderRadius: 3,
              background: '#5A4337',
            }}
          />
        </div>
        <div
          style={{
            position: 'absolute',
            left: 10,
            top: 210,
            width: 200,
            height: 140,
            borderRadius: '50% 50% 0 0',
            background: '#3E4A5A',
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          top: 400,
          left: 20,
          right: 20,
          textAlign: 'center',
          color: '#fff',
          fontSize: 19,
          fontWeight: 700,
        }}
      >
        {done ? 'Face check done' : hint}
      </div>
      {done && (
        <div
          style={{
            position: 'absolute',
            top: 450,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${pop(f, finish - 6)})`,
          }}
        >
          <DoneTick f={f} at={finish - 6} size={56} />
        </div>
      )}
      <div
        style={{
          position: 'absolute',
          top: 540,
          left: 30,
          right: 30,
          textAlign: 'center',
          color: 'rgba(255,255,255,0.6)',
          fontSize: 12.5,
        }}
      >
        Only you see the camera here. The photos go encrypted to our ID team.
      </div>
    </div>
  );
}
