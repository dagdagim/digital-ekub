import type { ReactNode } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { C, FONT } from '../theme';
import { ease, pop } from './motion';

export interface Step {
  /** First frame of the step. */
  at: number;
  title: string;
  /** One line under the title; optional. */
  note?: string;
}

/**
 * The page around the phone: the step count, the instruction in big type, a short line of
 * help, and the progress marks. One instruction at a time, written like a person explains it.
 */
export function Stage({ steps, children, end }: { steps: Step[]; children: ReactNode; end: number }) {
  const f = useCurrentFrame();
  let i = 0;
  steps.forEach((st, k) => {
    if (f >= st.at) i = k;
  });
  const step = steps[i]!;
  const enter = pop(f, step.at, 150, 18);
  const out = ease(f, end - 10, end);
  return (
    <AbsoluteFill style={{ background: C.canvas }}>
      {/* A flat block of the pot's yellow behind the heading: the brand, without decoration. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 1080,
          height: 520,
          background: C.sun,
        }}
      />
      <div style={{ position: 'absolute', left: 72, right: 72, top: 92, opacity: 1 - out }}>
        <div style={{ display: 'flex', gap: 10, marginBottom: 34 }}>
          {steps.map((st, k) => (
            <div
              key={st.at}
              style={{ flex: 1, height: 8, borderRadius: 4, background: 'rgba(22,24,29,0.16)' }}
            >
              <div
                style={{
                  height: '100%',
                  borderRadius: 4,
                  background: C.ink,
                  width: `${k < i ? 100 : k > i ? 0 : interpolate(f, [st.at, (steps[k + 1]?.at ?? end) - 1], [0, 100], { extrapolateRight: 'clamp' })}%`,
                }}
              />
            </div>
          ))}
        </div>
        <div
          style={{
            fontFamily: FONT.sans,
            fontWeight: 700,
            fontSize: 34,
            color: C.ink,
            opacity: 0.72,
            letterSpacing: 1,
          }}
        >
          STEP {i + 1} OF {steps.length}
        </div>
        <div
          style={{
            fontFamily: FONT.wide,
            fontWeight: 800,
            fontSize: 84,
            lineHeight: 1.02,
            letterSpacing: -1.5,
            color: C.ink,
            marginTop: 14,
            transform: `translateY(${(1 - enter) * 28}px)`,
            opacity: i === 0 && f < step.at + 1 ? 0 : 0.35 + 0.65 * Math.min(1, enter * 1.6),
          }}
        >
          {step.title}
        </div>
        {step.note && (
          <div
            style={{
              fontFamily: FONT.sans,
              fontSize: 38,
              lineHeight: 1.3,
              color: C.ink2,
              marginTop: 18,
              maxWidth: 900,
              opacity: 0.25 + 0.75 * ease(f, step.at + 4, step.at + 16),
            }}
          >
            {step.note}
          </div>
        )}
      </div>
      {children}
    </AbsoluteFill>
  );
}
