'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui';

/** Six members of a drawn Ekub, by the first letter of an Ethiopian name. */
const MEMBERS = ['ሀ', 'መ', 'ሰ', 'ዮ', 'ት', 'ብ'];
const R = 74;
const CX = 130;
const CY = 112;
const at = (i: number) => {
  const a = ((-90 + i * 60) * Math.PI) / 180;
  return { x: +(CX + R * Math.cos(a)).toFixed(1), y: +(CY + R * Math.sin(a)).toFixed(1) };
};

/**
 * One round of an Ekub, drawn: six members on a ring, the pot in the middle, and the gold turn
 * moving to the next member every few seconds. SVG and CSS only (the CSP allows no inline style).
 */
export function RoundDrawing() {
  return (
    <svg className="round-drawing" viewBox="0 0 260 224" aria-hidden="true" focusable="false">
      <circle cx={CX} cy={CY} r={R} className="rd-ring" />
      <g className="rd-turn">
        <circle cx={at(0).x} cy={at(0).y} r={24} className="rd-halo" />
        <path d={`M${CX} ${CY}L${CX} ${CY - R + 30}`} className="rd-hand" />
      </g>
      <g className="rd-pot">
        <ellipse cx={CX} cy={CY + 12} rx={26} ry={9} className="rd-coin-edge" />
        <rect x={CX - 26} y={CY - 2} width={52} height={14} className="rd-coin-edge" />
        <ellipse cx={CX} cy={CY - 2} rx={26} ry={9} className="rd-coin-face" />
        <ellipse cx={CX} cy={CY - 2} rx={17} ry={5.6} className="rd-coin-rim" />
        <text x={CX} y={CY + 34} className="rd-pot-label">
          pot
        </text>
      </g>
      {MEMBERS.map((m, i) => {
        const p = at(i);
        return (
          <g key={m} className={`rd-member t${i + 1}`}>
            <circle cx={p.x} cy={p.y} r={18} />
            <text x={p.x} y={p.y + 6}>
              {m}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The first thing someone sees before they are in any Ekub. */
export function Welcome({ canOrganize }: { canOrganize: boolean }) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <h2 id="welcome-title">Start saving with people you trust</h2>
        <p>
          In an Ekub everyone puts in the same amount each round, and one member takes the whole pot, in the
          order you all agreed. Join a group you already know, or find a public one.
        </p>
        <div className="welcome-actions">
          <Link href="/invitations" className="button primary">
            <Icon name="key" /> Join with a code
          </Link>
          <Link href="/discover" className="button">
            <Icon name="compass" /> Find a public Ekub
          </Link>
          {canOrganize && (
            <Link href="/ekubs/new" className="button">
              <Icon name="plus" /> Start one
            </Link>
          )}
        </div>
      </div>
      <div className="welcome-art">
        <RoundDrawing />
      </div>
    </section>
  );
}

export interface SetupStep {
  done: boolean;
  title: string;
  body: string;
  href: string;
  cta: string;
}

/** What is left before the first round: a short checklist that shrinks as it is done. */
export function SetupSteps({
  steps,
  title = 'Before your first round',
}: {
  steps: SetupStep[];
  title?: string;
}) {
  const done = steps.filter((s) => s.done).length;
  return (
    <section className="card setup" aria-labelledby="setup-title">
      <div className="setup-head">
        <div>
          <h2 id="setup-title">{title}</h2>
          <p>
            {done} of {steps.length} done
          </p>
        </div>
        <progress value={done} max={steps.length} aria-label="Setup progress" />
      </div>
      <ol className="setup-steps">
        {steps.map((s, i) => (
          <li key={s.title} className={s.done ? 'done' : undefined}>
            <span className="step-mark" aria-hidden="true">
              {s.done ? <Icon name="check" /> : i + 1}
            </span>
            <div className="step-text">
              <strong>
                {s.title}
                {s.done && <span className="sr-only"> (done)</span>}
              </strong>
              <span>{s.body}</span>
            </div>
            {!s.done && (
              <Link href={s.href} className="button small">
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
