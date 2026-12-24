import QRCode from 'qrcode';

/**
 * A QR code drawn as one SVG path from the encoded modules: no canvas, no image URL and no inline
 * style, so it passes the page's content security policy and stays sharp at any size.
 */
export function Qr({ text, label, size = 200 }: { text: string; label: string; size?: number }) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (modules.get(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  }
  const view = n + 8;
  return (
    <svg
      className="qr"
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${view} ${view}`}
      shapeRendering="crispEdges"
    >
      <rect width={view} height={view} fill="#fff" />
      <path d={d} fill="#16181d" />
    </svg>
  );
}
