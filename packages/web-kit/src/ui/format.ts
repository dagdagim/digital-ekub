const TZ = 'Africa/Addis_Ababa';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export function isMoney(v: unknown): v is { amount: string; currency: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { amount?: unknown }).amount === 'string' &&
    typeof (v as { currency?: unknown }).currency === 'string' &&
    Object.keys(v).length === 2
  );
}

/** "1500.5" → { neg: false, whole: "1,500", frac: "50" }: always two decimals, no floating point. */
export function moneyParts(amount: string): { neg: boolean; whole: string; frac: string } {
  const [whole = '0', frac = ''] = amount.trim().split('.');
  const neg = whole.startsWith('-');
  const digits = (neg ? whole.slice(1) : whole).replace(/^0+(?=\d)/, '') || '0';
  return {
    neg,
    whole: digits.replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    frac: frac.padEnd(2, '0').slice(0, Math.max(2, frac.length)),
  };
}

/** "1500.00" ETB → "1,500.00 ETB" without passing through floating point. */
export function formatMoney(m: { amount: string; currency: string }): string {
  const { neg, whole, frac } = moneyParts(m.amount);
  return `${neg ? '-' : ''}${whole}.${frac} ${m.currency}`;
}

/** Sum of amounts in one currency, in integer cents (santim); null when currencies differ. */
export function sumMoney(
  items: ReadonlyArray<{ amount: string; currency: string }>,
  currency = 'ETB',
): { amount: string; currency: string } | null {
  let cents = 0n;
  for (const m of items) {
    if (m.currency !== currency) return null;
    const [w = '0', f = ''] = m.amount.trim().split('.');
    const neg = w.startsWith('-');
    const v = BigInt((neg ? w.slice(1) : w) || '0') * 100n + BigInt((f + '00').slice(0, 2));
    cents += neg ? -v : v;
  }
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  return { amount: `${neg ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`, currency };
}

/** An amount times a whole number ("2500.00" × 4 members), in integer cents. */
export function timesMoney(
  m: { amount: string; currency: string },
  times: number,
): { amount: string; currency: string } {
  const one = sumMoney([m], m.currency)!;
  const cents = BigInt(one.amount.replace('.', '')) * BigInt(Math.max(0, Math.trunc(times)));
  const s = (cents < 0n ? -cents : cents).toString().padStart(3, '0');
  return { amount: `${cents < 0n ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`, currency: m.currency };
}

/**
 * `PENDING_CONFIRMATION` → `Pending confirmation`. Anything that is not a code is returned as is,
 * and so are acronyms and identifiers (`CBE`, `ETB`, `AB12CD`): only values with an underscore,
 * or words of four letters or more, read better in sentence case.
 */
export function humanizeCode(v: string): string {
  if (!/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/.test(v)) return v;
  if (!v.includes('_') && (v.length < 4 || /\d/.test(v))) return v;
  const s = v
    .split('_')
    .map((w) => (ACRONYMS.has(w) ? w : w.toLowerCase()))
    .join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Words that stay in capitals inside a humanized code: "KEBELE_ID" → "Kebele ID". */
const ACRONYMS = new Set(['ID', 'KYC', 'ETB', 'CBE', 'PIN', 'OTP', 'SMS', 'TIN', 'URL', 'API', 'TOTP']);

/** Initials for an avatar: "Selamawit Tesfaye" → "ST". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts;
  return (
    letters
      .map((p) => Array.from(p)[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  );
}

/** A stable tone (1–6) for a name, so a member keeps their colour everywhere. */
export function toneOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 6) + 1;
}

export function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && ISO.test(v);
}

/** Addis Ababa time, the operating timezone of the platform. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

/** One-line text for a table cell. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (isMoney(v)) return formatMoney(v);
  if (isIsoDate(v)) return formatDate(v);
  // A list of plain values reads as a list, not as JSON.
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object')) {
    const s = v.map((x) => cellText(x)).join(', ');
    return s.length > 80 ? `${s.slice(0, 77)}…` : s || '—';
  }
  if (typeof v === 'object') {
    const s = JSON.stringify(v);
    return s.length > 80 ? `${s.slice(0, 77)}…` : s;
  }
  const s = String(v);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

export function isUrl(v: unknown): v is string {
  return typeof v === 'string' && /^https?:\/\/\S+$/.test(v);
}

/** Status words get a colour class; anything else is neutral. */
export function tone(v: unknown): 'good' | 'bad' | 'warn' | 'info' | null {
  if (typeof v !== 'string') return null;
  if (
    /^(ACTIVE|APPROVED|EXECUTED|CONFIRMED|COMPLETED|SUCCEEDED|SETTLED|MATCHED|RESOLVED|READY|VERIFIED|CLEAN|SENT|PASSED|BALANCED)$/.test(
      v,
    )
  )
    return 'good';
  if (
    /^(FAILED|REJECTED|SUSPENDED|LOCKED|CRITICAL|DEFAULTED|CANCELLED|REVOKED|EXPIRED|DELETED|TERMINATED|UNBALANCED)$/.test(
      v,
    )
  )
    return 'bad';
  if (
    /^(PENDING.*|OPEN|ESCALATED|OVERDUE|NEEDS_REVIEW|HIGH|AWAITING_INFO|UNRESOLVED|QUEUED|RUNNING|SUBMITTED)$/.test(
      v,
    )
  )
    return 'warn';
  if (/^(ASSIGNED|UNDER_REVIEW|IN_REVIEW|ACKNOWLEDGED|PROCESSING|MEDIUM|RECRUITING|SCHEDULED)$/.test(v))
    return 'info';
  return null;
}
