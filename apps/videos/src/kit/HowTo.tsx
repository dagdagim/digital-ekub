import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { EndCard, TitleCard } from './Cards';
import { ease, pop } from './motion';
import { Phone } from './Phone';
import { Stage, type Step } from './Stage';
import { Tap, type TapStop } from './Tap';

/** Frames (30 fps): the title card, then the phone part, then the closing card. */
export const INTRO = 96;
export const OUTRO = 150;

export interface HowToSpec {
  id: string;
  title: string[];
  length: string;
  steps: Step[];
  /** Length of the phone part. */
  len: number;
  taps: TapStop[];
  /** Phone-part frames where something is finished (signed, paid, linked): a soft chime. */
  done?: number[];
  end: { line: string[]; sub: string };
  /** The screen, in 390-wide points below the status bar, at phone-part frame f. */
  screen: (f: number) => ReactNode;
  /** Extra phone movement (a zoom on what matters). */
  phone?: (f: number) => CSSProperties;
}

export const framesOf = (spec: HowToSpec) => INTRO + spec.len + OUTRO;

/** One how-to video: title card, the steps on a phone, the closing card, music and taps. */
export function HowTo({ spec }: { spec: HowToSpec }) {
  const total = framesOf(spec);
  const presses = spec.taps.filter((t) => t.press);
  const firstTap = spec.taps[0]?.at ?? 0;
  const lastTap = spec.taps[spec.taps.length - 1]?.at ?? 0;
  return (
    <AbsoluteFill>
      <Music file="guide.wav" total={total} volume={0.34} />
      <Sequence durationInFrames={INTRO + 8}>
        <TitleCard kicker="HOW TO" lines={spec.title} length={spec.length} />
      </Sequence>
      <Sequence from={INTRO} durationInFrames={spec.len}>
        <PhonePart spec={spec} appear={Math.max(0, firstTap - 24)} leave={lastTap + 40} />
      </Sequence>
      <Sequence from={INTRO + spec.len}>
        <EndCard
          line={spec.end.line}
          sub={spec.end.sub}
          foot="More short guides in Discover → How-to videos"
        />
      </Sequence>
      {presses.map((t) => (
        <Sequence key={`tap-${t.at}`} from={INTRO + t.at} durationInFrames={8}>
          <Audio src={staticFile('audio/tap.wav')} volume={0.55} />
        </Sequence>
      ))}
      {(spec.done ?? []).map((at) => (
        <Sequence key={`done-${at}`} from={INTRO + at} durationInFrames={48}>
          <Audio src={staticFile('audio/done.wav')} volume={0.5} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

/** Background music, faded in and out, a little lower while the phone part runs. */
export function Music({ file, total, volume }: { file: string; total: number; volume: number }) {
  return (
    <Audio
      src={staticFile(`audio/${file}`)}
      volume={(f) =>
        volume *
        interpolate(f, [0, 12, total - 40, total - 2], [0, 1, 1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      }
    />
  );
}

function PhonePart({ spec, appear, leave }: { spec: HowToSpec; appear: number; leave: number }) {
  const f = useCurrentFrame();
  const rise = pop(f, 0, 120, 18);
  const fall = ease(f, spec.len - 14, spec.len);
  const extra = spec.phone?.(f) ?? {};
  return (
    <Stage steps={spec.steps} end={spec.len}>
      <Phone
        style={{
          left: 122,
          top: 600 + (1 - rise) * 500 + fall * 900,
          transformOrigin: '50% 22%',
          ...extra,
        }}
      >
        <div style={{ position: 'relative', height: 900, overflow: 'hidden' }}>{spec.screen(f)}</div>
        <Tap appear={appear} leave={leave} stops={spec.taps} />
      </Phone>
    </Stage>
  );
}

/**
 * Screens pushed one after another, the way the app navigates: the new one slides in from the
 * right, the old one moves a little left. `pages` are [first frame, screen].
 */
export function Flow({ f, pages }: { f: number; pages: Array<[number, ReactNode]> }) {
  return (
    <>
      {pages.map(([at, page], i) => {
        const next = pages[i + 1]?.[0];
        const inP = i === 0 ? 1 : ease(f, at, at + 18);
        const outP = next === undefined ? 0 : ease(f, next, next + 18);
        if (f < at - 1 || (next !== undefined && f > next + 20)) return null;
        return (
          <div
            key={at}
            style={{
              position: 'absolute',
              inset: 0,
              background: '#F1F2F4',
              transform: `translateX(${(1 - inP) * 100 - outP * 28}%)`,
            }}
          >
            {page}
          </div>
        );
      })}
    </>
  );
}

/** Content placed at a fixed point of the screen (points below the status bar). */
export function At({
  y,
  x = 16,
  w,
  children,
  style,
}: {
  y: number;
  x?: number;
  w?: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div style={{ position: 'absolute', top: y, left: x, width: w ?? 390 - x * 2, ...style }}>{children}</div>
  );
}

/** Screen y (for taps) of a point given below the status bar. */
export const sy = (y: number) => 40 + y;
