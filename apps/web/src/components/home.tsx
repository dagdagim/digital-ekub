'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n/I18n';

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
      <circle cx={CX} cy={CY} r={27} className="rd-pot" />
      <text x={CX} y={CY + 7} className="rd-pot-label">
        ብር
      </text>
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
  const t = useT();
  return (
    <section className="sun welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <h2 id="welcome-title">{t('Find your circle')}</h2>
        <p>
          {t(
            'Everyone puts in the same amount each round, and each round one member takes the whole pot. Join people you know with the code they sent you.',
          )}
        </p>
        <div className="welcome-actions">
          <Link href="/invitations" className="button primary">
            {t('Join with a code')}
          </Link>
          <Link href={canOrganize ? '/ekubs/new' : '/discover'} className="button ghost">
            {canOrganize ? t('Start your own') : t('Find a public Ekub')}
          </Link>
        </div>
      </div>
      <RoundDrawing />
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

/** What is still missing before the first round. Finished steps leave the list. */
export function SetupSteps({ steps, title }: { steps: SetupStep[]; title: string }) {
  const left = steps.filter((s) => !s.done);
  return (
    <section className="setup" aria-labelledby="setup-title">
      <h2 id="setup-title">{title}</h2>
      <ul>
        {left.map((s) => (
          <li key={s.title}>
            <Link href={s.href}>
              <span className="setup-text">
                <strong>{s.title}</strong>
                <span>{s.body}</span>
              </span>
              <span className="setup-go">
                {s.cta} <Icon name="arrowRight" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
