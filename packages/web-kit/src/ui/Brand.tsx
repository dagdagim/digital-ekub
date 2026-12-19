import Link from 'next/link';

/**
 * The mark: an Ekub is a ring of members and one pot that goes round. Six segments, one of
 * them gold: the member whose turn it is this round.
 */
const SEGMENTS = 6;
const GAP = 16; // degrees between segments
const R = 11;
const C = 16;

function arc(i: number): string {
  const span = 360 / SEGMENTS;
  const a0 = ((i * span + GAP / 2 - 90) * Math.PI) / 180;
  const a1 = (((i + 1) * span - GAP / 2 - 90) * Math.PI) / 180;
  const p = (a: number) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`;
  return `M${p(a0)}A${R} ${R} 0 0 1 ${p(a1)}`;
}

const ARCS = Array.from({ length: SEGMENTS }, (_, i) => arc(i));

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`brand-mark ${className ?? ''}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
    >
      {ARCS.map((d, i) => (
        <path key={d} d={d} strokeWidth={3.2} className={i === 0 ? 'turn' : 'ring'} />
      ))}
      <circle cx={C} cy={C} r={3.4} className="pot" />
    </svg>
  );
}

/** Mark and name; `tag` marks the staff portal. */
export function Wordmark({ href = '/', tag }: { href?: string; tag?: string }) {
  return (
    <Link href={href} className="wordmark" aria-label={tag ? `Digital Ekub ${tag}` : 'Digital Ekub home'}>
      <BrandMark />
      <span>Digital Ekub</span>
      {tag && <span className="tag">{tag}</span>}
    </Link>
  );
}
