import Link from 'next/link';

/**
 * The mark: an Ekub is a ring of members and one pot that goes round. Six segments are the
 * members; the gold one is whose turn it is, and the hand points from the pot to them, like a
 * dial that moves one member each round. Geometry matches docs/brand/logo-mark.svg.
 */
const SEGMENTS = [
  'M36.95 10.56A22 22 0 0 1 48.09 17',
  'M53.04 25.57A22 22 0 0 1 53.04 38.43',
  'M48.09 47A22 22 0 0 1 36.95 53.44',
  'M27.05 53.44A22 22 0 0 1 15.91 47',
  'M10.96 38.43A22 22 0 0 1 10.96 25.57',
  'M15.91 17A22 22 0 0 1 27.05 10.56',
];
const HAND = 'M32 32L38.6 20.57';

function Ring({ animated }: { animated?: boolean }) {
  return (
    <>
      {SEGMENTS.map((d, i) => (
        <path
          key={d}
          d={d}
          strokeWidth={7}
          className={animated ? `seg seg-${i}` : i === 0 ? 'turn' : 'ring'}
        />
      ))}
      <path d={HAND} strokeWidth={4.6} className="hand" />
    </>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`brand-mark ${className ?? ''}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
    >
      <Ring />
      <circle cx={32} cy={32} r={7.6} className="pot" />
      <circle cx={32} cy={32} r={4.4} className="rim" strokeWidth={1.5} />
    </svg>
  );
}

/**
 * Loading, told with the mark: the ring lies tilted in 3D, the turn moves from member to member
 * with the hand following it, and the pot spins above the middle. Pure CSS (no inline styles),
 * still under prefers-reduced-motion.
 */
export function BrandLoader({
  label = 'Loading…',
  size = 'md',
  showLabel = false,
  decorative = false,
  className,
}: {
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  /** Ornament only: hidden from assistive technology and not announced. */
  decorative?: boolean;
  className?: string;
}) {
  if (decorative) {
    return (
      <div className={`brand-loader ${size} ${className ?? ''}`} aria-hidden="true">
        <div className="bl-scene">
          <div className="bl-plate">
            <svg viewBox="0 0 64 64" fill="none" strokeLinecap="round">
              <Ring animated />
            </svg>
          </div>
          <div className="bl-coin">
            <span className="bl-coin-face" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`brand-loader ${size} ${className ?? ''}`} role="status">
      <div className="bl-scene" aria-hidden="true">
        <div className="bl-plate">
          <svg viewBox="0 0 64 64" fill="none" strokeLinecap="round">
            <Ring animated />
          </svg>
        </div>
        <div className="bl-coin">
          <span className="bl-coin-face" />
        </div>
      </div>
      <span className={showLabel ? 'bl-label' : 'sr-only'}>{label}</span>
    </div>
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
