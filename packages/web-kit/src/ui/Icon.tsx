/**
 * The icon set of both web apps: 24px grid, 1.75 stroke, round joins. Drawn here (no icon font,
 * no emoji) so they inherit `currentColor` and need nothing from another origin.
 */
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const PATHS = {
  sun: [
    circle(12, 12, 3.8),
    'M12 2.8v2',
    'M12 19.2v2',
    'M2.8 12h2',
    'M19.2 12h2',
    'm5.5 5.5 1.4 1.4',
    'm17.1 17.1 1.4 1.4',
    'm5.5 18.5 1.4-1.4',
    'm17.1 6.9 1.4-1.4',
  ],
  minus: ['M6 12h12'],
  help: [circle(12, 12, 8.8), 'M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.2-2.6 4', 'M12 17v.1'],
  moon: ['M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z'],
  home: ['M3.5 10.5 12 3.5l8.5 7', 'M5.5 9v11h13V9', 'M10 20v-5.5h4V20'],
  circle: [
    // An Ekub: members around one ring, and the pot that goes round.
    'M7.6 6.2A7.5 7.5 0 0 1 16.4 6.2',
    'M19.4 10.6a7.5 7.5 0 0 1-3 7.4',
    'M7.6 18A7.5 7.5 0 0 1 4.6 10.6',
    circle(12, 4.5, 2),
    circle(18.5, 16, 2),
    circle(5.5, 16, 2),
    circle(12, 12, 1.4),
  ],
  coins: [
    'M4 7c0-1.66 3.58-3 8-3s8 1.34 8 3-3.58 3-8 3-8-1.34-8-3Z',
    'M4 7v5c0 1.66 3.58 3 8 3s8-1.34 8-3V7',
    'M4 12v5c0 1.66 3.58 3 8 3s8-1.34 8-3v-5',
  ],
  bell: ['M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z', 'M10 20.5a2 2 0 0 0 4 0'],
  key: [circle(8, 15.5, 4), 'm11 12.5 9-9', 'm16.5 7 3 3', 'm14 9.5 2 2'],
  compass: [circle(12, 12, 9), 'm15.5 8.5-2 5-5 2 2-5 5-2Z'],
  scale: [
    'M12 4v16',
    'M7 20h10',
    'M5 7h14',
    'm5 7-2.5 6a2.5 2.5 0 0 0 5 0L5 7Z',
    'm19 7-2.5 6a2.5 2.5 0 0 0 5 0L19 7Z',
  ],
  briefcase: ['M3.5 8h17v11.5h-17Z', 'M9 8V5h6v3', 'M3.5 13h17'],
  plus: ['M12 5v14', 'M5 12h14'],
  user: [circle(12, 8, 4), 'M4.5 20.5c.9-3.8 3.9-6 7.5-6s6.6 2.2 7.5 6'],
  users: [
    circle(9, 8, 3.5),
    'M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5',
    circle(17, 9, 2.5),
    'M16.6 14.6c2.5.2 4.2 1.9 4.9 5.4',
  ],
  bank: ['M3 9.5 12 4.5l9 5', 'M5.5 10.5V18', 'M10 10.5V18', 'M14 10.5V18', 'M18.5 10.5V18', 'M3.5 20.5h17'],
  shield: ['M12 3.5 5 6.5V12c0 4.1 2.9 7.3 7 8.5 4.1-1.2 7-4.4 7-8.5V6.5l-7-3Z', 'm9 12 2 2 4-4'],
  card: ['M3 6h18v12H3Z', 'M3 10h18', 'M7 14.5h3'],
  lock: ['M6 11h12v9.5H6Z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  chevronRight: ['m9.5 6 6 6-6 6'],
  chevronDown: ['m6 9.5 6 6 6-6'],
  arrowLeft: ['M19 12H5', 'm11 18-6-6 6-6'],
  arrowRight: ['M5 12h14', 'm13 6 6 6-6 6'],
  check: ['m5 12.5 4.5 4.5L19 7.5'],
  checkCircle: [circle(12, 12, 9), 'm8 12.5 2.8 2.8L16.5 9.5'],
  alert: ['M12 3.8 2.8 19.5h18.4L12 3.8Z', 'M12 10v4', 'M12 16.8v.2'],
  info: [circle(12, 12, 9), 'M12 11v5.5', 'M12 7.8v.2'],
  x: ['m6 6 12 12', 'M18 6 6 18'],
  logout: ['M14.5 4H19v16h-4.5', 'M9.5 8 5.5 12l4 4', 'M5.5 12H15'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  refresh: ['M19.5 11.5A7.5 7.5 0 1 0 17.3 17', 'M20 5v6.5h-6.5'],
  file: ['M6 3h8.5L19 7.5V21H6Z', 'M14 3v5h5'],
  calendar: ['M4 6h16v14.5H4Z', 'M4 10.5h16', 'M8.5 3.5v4', 'M15.5 3.5v4'],
  clock: [circle(12, 12, 9), 'M12 7v5l3.5 2'],
  grid: ['M4 4h7v7H4Z', 'M13 4h7v7h-7Z', 'M4 13h7v7H4Z', 'M13 13h7v7h-7Z'],
  inbox: ['M3 13.5 6 5h12l3 8.5V19H3Z', 'M3 13.5h5l1.2 2.5h5.6l1.2-2.5h5'],
  activity: ['M3 12h4l3-7.5 4 15 3-7.5h4'],
  sliders: [
    'M4 6.5h9',
    'M18 6.5h2',
    'M4 12h3',
    'M11 12h9',
    'M4 17.5h11',
    circle(15.5, 6.5, 2.2),
    circle(9, 12, 2.2),
    circle(17.5, 17.5, 2.2),
  ],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z', circle(12, 12, 3)],
  search: [circle(11, 11, 6.5), 'm20 20-4.2-4.2'],
  wallet: ['M4 7.5h15.5V19H5a1 1 0 0 1-1-1V7.5Z', 'M4 7.5V6a2 2 0 0 1 2-2h11v3.5', 'M16 13.2h.5'],
  external: ['M14 4h6v6', 'm20 4-8.5 8.5', 'M18 14v6H4V6h6'],
  upload: ['M12 15.5V4', 'm7 9 5-5 5 5', 'M4 20h16'],
  copy: ['M8.5 8.5h11v11h-11Z', 'M15.5 8.5V4.5h-11v11h4'],
  megaphone: ['M4 10v4h3l7.5 4.5v-13L7 10H4Z', 'M18 9a4 4 0 0 1 0 6'],
  list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.5', 'M4.5 12h.5', 'M4.5 18h.5'],
  receipt: ['M6 3h12v18l-3-2-3 2-3-2-3 2Z', 'M9 8h6', 'M9 12h6', 'M9 16h3'],
  send: ['M20.5 3.5 10 14', 'm20.5 3.5-6.5 17-4-6.5-6.5-4 17-6.5Z'],
  device: ['M7 3h10v18H7Z', 'M11 18h2'],
  flag: ['M5 21V4', 'M5 4.5h11.5l-2 4 2 4H5'],
  star: ['m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z'],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  className,
  label,
  size,
}: {
  name: IconName;
  className?: string;
  /** Accessible name; without one the icon is decorative. */
  label?: string;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`icon ${className ?? ''}`}
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
