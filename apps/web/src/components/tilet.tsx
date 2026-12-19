/**
 * Tilet: the woven border of a habesha kemis, drawn as one repeating tile. It is the only
 * ornament in the product and appears only beside the yellow of the sign-in and welcome pages.
 */
export function Tilet({ id, className }: { id: string; className?: string }) {
  return (
    <svg
      className={`tilet ${className ?? ''}`}
      aria-hidden="true"
      focusable="false"
      width="100%"
      height="100%"
    >
      <defs>
        <pattern id={id} width="72" height="72" patternUnits="userSpaceOnUse">
          <rect width="72" height="72" className="tl-ground" />
          <path d="M0 0h12v72H0zM60 0h12v72H60z" className="tl-ink" />
          <path
            d="M3 0l6 6-6 6zM3 12l6 6-6 6zM3 24l6 6-6 6zM3 36l6 6-6 6zM3 48l6 6-6 6zM3 60l6 6-6 6z"
            className="tl-sun"
          />
          <path
            d="M69 0l-6 6 6 6zM69 12l-6 6 6 6zM69 24l-6 6 6 6zM69 36l-6 6 6 6zM69 48l-6 6 6 6zM69 60l-6 6 6 6z"
            className="tl-sun"
          />
          <path d="M36 2 58 36 36 70 14 36Z" className="tl-red" />
          <path d="M36 14 50 36 36 58 22 36Z" className="tl-ground" />
          <path d="M33 22h6v11h9v6h-9v11h-6V39h-9v-6h9Z" className="tl-ink" />
          <path d="M14 0h14L14 21ZM58 0H44l14 21ZM14 72h14L14 51ZM58 72H44l14-21Z" className="tl-green" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
