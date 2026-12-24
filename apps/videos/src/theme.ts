/** The app's own colours and type (apps/mobile/lib/shared/theme/tokens.dart), nothing invented. */
export const C = {
  canvas: '#F1F2F4',
  surface: '#FFFFFF',
  surface2: '#F7F8F9',
  sunken: '#E9EBEE',
  line: '#E3E5E9',
  ink: '#16181D',
  ink2: '#3B3F47',
  ink3: '#6B707A',
  sun: '#FFC72C',
  sunInk: '#16181D',
  goldSoft: '#FFF1C9',
  goldText: '#6E4F00',
  good: '#17663A',
  goodSoft: '#DFF3E6',
  info: '#1F5FA8',
  infoSoft: '#E3EEFA',
} as const;

export const FONT = {
  sans: 'Archivo, system-ui, sans-serif',
  wide: '"Archivo Wide", Archivo, system-ui, sans-serif',
} as const;

export const FPS = 30;
export const W = 1080;
export const H = 1920;

/** Seconds to frames. */
export const s = (seconds: number) => Math.round(seconds * FPS);
