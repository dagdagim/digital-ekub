import { ADDIS_ABABA_TZ } from './clock';

/** Ethiopian (Ge'ez) calendar month names, transliterated. Month 13 is Pagume (5 or 6 days). */
export const ETHIOPIAN_MONTHS = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miyazya',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
] as const;

export interface EthiopianDate {
  year: number;
  month: number;
  day: number;
}

/** Julian day number of a proleptic Gregorian date. */
function jdnFromGregorian(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

/** Offset of the Ethiopian (Amete Mihret) epoch used by the standard JDN conversion. */
const ETHIOPIC_EPOCH_OFFSET = 1723856;

/** Gregorian calendar date → Ethiopian calendar date. */
export function toEthiopian(y: number, m: number, d: number): EthiopianDate {
  const jdn = jdnFromGregorian(y, m, d);
  const r = (jdn - ETHIOPIC_EPOCH_OFFSET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    year: 4 * Math.floor((jdn - ETHIOPIC_EPOCH_OFFSET) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
    month: Math.floor(n / 30) + 1,
    day: (n % 30) + 1,
  };
}

/** An instant as an Ethiopian date and Addis Ababa local time, e.g. "Tahsas 29, 2016 · 14:05". */
export function formatEthiopian(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ADDIS_ABABA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const e = toEthiopian(get('year'), get('month'), get('day'));
  const hh = String(get('hour')).padStart(2, '0');
  const mm = String(get('minute')).padStart(2, '0');
  return `${ETHIOPIAN_MONTHS[e.month - 1]} ${e.day}, ${e.year} · ${hh}:${mm}`;
}
