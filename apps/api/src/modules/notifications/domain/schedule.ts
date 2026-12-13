import type { Locale } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { formatEthiopian } from '../../../common/time/ethiopian-date';
import { ADDIS_ABABA_TZ } from '../../../common/time/clock';

/** Addis Ababa is UTC+3 all year (no daylight saving). */
const EAT_OFFSET_HOURS = 3;

export interface QuietHours {
  startHour: number;
  endHour: number;
}

/** Parses "21-7" (local start-end hours); empty string means no quiet hours. */
export function parseQuietHours(spec: string): QuietHours | null {
  if (!spec) return null;
  const [s, e] = spec.split('-').map(Number);
  if (s === undefined || e === undefined || s > 23 || e > 23 || s === e) return null;
  return { startHour: s, endHour: e };
}

/**
 * When a non-urgent notification may be delivered: `now`, or the end of the quiet window
 * (Addis Ababa local time) when `now` falls inside it. Windows may wrap midnight.
 */
export function deliverAt(now: Date, quiet: QuietHours | null): Date {
  if (!quiet) return now;
  const local = new Date(now.getTime() + EAT_OFFSET_HOURS * 3600_000);
  const hour = local.getUTCHours();
  const inside =
    quiet.startHour < quiet.endHour
      ? hour >= quiet.startHour && hour < quiet.endHour
      : hour >= quiet.startHour || hour < quiet.endHour;
  if (!inside) return now;
  const end = new Date(local);
  end.setUTCHours(quiet.endHour, 0, 0, 0);
  if (end.getTime() <= local.getTime()) end.setUTCDate(end.getUTCDate() + 1);
  return new Date(end.getTime() - EAT_OFFSET_HOURS * 3600_000);
}

/** "1,500.00 ETB" — the same text in both locales. */
export function formatAmount(santim: bigint): string {
  const [whole, frac] = Money.ofSantim(santim).toDecimalString().split('.');
  return `${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac} ETB`;
}

/** Gregorian for English, Ethiopian calendar for Amharic; always Addis Ababa time. */
export function formatDate(instant: Date, locale: Locale): string {
  if (locale === 'am') return formatEthiopian(instant);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ADDIS_ABABA_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
}
