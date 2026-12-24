import type { ReactNode } from 'react';

/**
 * Blocks drawn in a slight three-quarter view: the front face toward us, the top and the right
 * side receding up and to the right. Light comes from the top left, so tops are lighter and
 * right sides darker, the way a lit 3D block reads. Front faces carry a soft sheen and a darker
 * foot (ambient occlusion), which is most of what makes flat shapes look solid.
 */

/** Where depth goes on screen, per unit of depth. */
export const DX = 0.5;
export const DY = -0.36;

/** Mixes a #rrggbb colour toward white (amt > 0) or black (amt < 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt)),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Gradients every block shares; put once in each scene's <svg>. */
export function Defs() {
  return (
    <defs>
      <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.04" />
        <stop offset="1" stopColor="#000" stopOpacity="0.16" />
      </linearGradient>
      <linearGradient id="sheenX" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
        <stop offset="1" stopColor="#000" stopOpacity="0.1" />
      </linearGradient>
      <radialGradient id="shadow">
        <stop offset="0" stopColor="#000" stopOpacity="0.38" />
        <stop offset="0.7" stopColor="#000" stopOpacity="0.12" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="gold" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#FFF0B0" />
        <stop offset="0.45" stopColor="#FFC72C" />
        <stop offset="1" stopColor="#C88A00" />
      </radialGradient>
      <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.75">
        <stop offset="0.6" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.35" />
      </radialGradient>
    </defs>
  );
}

/**
 * A box. (x, y) is the front face's top-left; w × h the front face; d how deep it goes.
 * `children` are drawn on the front face (a face, a logo, a label).
 */
export function Cube({
  x,
  y,
  w,
  h,
  d,
  color,
  top,
  side,
  r = 5,
  children,
  noSheen = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  d: number;
  color: string;
  top?: string;
  side?: string;
  r?: number;
  children?: ReactNode;
  noSheen?: boolean;
}) {
  const dx = d * DX;
  const dy = d * DY;
  const topC = top ?? shade(color, 0.22);
  const sideC = side ?? shade(color, -0.28);
  return (
    <g>
      <path d={`M${x} ${y + r}L${x + dx} ${y + dy + r}L${x + w + dx} ${y + dy}L${x + w} ${y}Z`} fill={topC} />
      <path
        d={`M${x + w} ${y}L${x + w + dx} ${y + dy}L${x + w + dx} ${y + h + dy}L${x + w} ${y + h}Z`}
        fill={sideC}
      />
      {/* The side darkens toward the back. */}
      <path
        d={`M${x + w} ${y}L${x + w + dx} ${y + dy}L${x + w + dx} ${y + h + dy}L${x + w} ${y + h}Z`}
        fill="url(#sheenX)"
        opacity="0.6"
      />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={color} />
      {!noSheen && <rect x={x} y={y} width={w} height={h} rx={r} fill="url(#sheen)" />}
      {/* A thin lit edge where the top meets the front. */}
      <path
        d={`M${x + r} ${y + 0.8}L${x + w} ${y + 0.8}`}
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
      {children}
    </g>
  );
}

/** An upright cylinder (a tin, a coin on its edge seen from above), centre-bottom at (cx, by). */
export function Cylinder({
  cx,
  by,
  rx,
  h,
  color,
  band,
  open = false,
}: {
  cx: number;
  by: number;
  rx: number;
  h: number;
  color: string;
  band?: string;
  open?: boolean;
}) {
  const ry = rx * 0.32;
  const ty = by - h;
  return (
    <g>
      <path
        d={`M${cx - rx} ${ty}L${cx - rx} ${by}A${rx} ${ry} 0 0 0 ${cx + rx} ${by}L${cx + rx} ${ty}Z`}
        fill={color}
      />
      {band && <rect x={cx - rx} y={ty + h * 0.28} width={rx * 2} height={h * 0.44} fill={band} />}
      {/* Round shading: light on the left, dark on the right. */}
      <path
        d={`M${cx - rx} ${ty}L${cx - rx} ${by}A${rx} ${ry} 0 0 0 ${cx + rx} ${by}L${cx + rx} ${ty}Z`}
        fill="url(#sheenX)"
        opacity="1.4"
      />
      <ellipse cx={cx} cy={ty} rx={rx} ry={ry} fill={open ? shade(color, -0.55) : shade(color, 0.3)} />
      {open && (
        <ellipse cx={cx} cy={ty} rx={rx} ry={ry} fill="none" stroke={shade(color, 0.4)} strokeWidth="4" />
      )}
    </g>
  );
}

/** The soft shadow a thing casts on the floor. */
export const Shadow = ({ cx, cy, w, o = 1 }: { cx: number; cy: number; w: number; o?: number }) => (
  <ellipse cx={cx} cy={cy} rx={w / 2} ry={w / 7} fill="url(#shadow)" opacity={o} />
);
