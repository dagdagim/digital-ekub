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

/** "1500.00" ETB → "1,500.00 ETB" without passing through floating point. */
export function formatMoney(m: { amount: string; currency: string }): string {
  const [whole = '0', frac = '00'] = m.amount.split('.');
  const neg = whole.startsWith('-');
  const digits = neg ? whole.slice(1) : whole;
  return `${neg ? '-' : ''}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac} ${m.currency}`;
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
  if (/^(ASSIGNED|UNDER_REVIEW|ACKNOWLEDGED|PROCESSING|MEDIUM)$/.test(v)) return 'info';
  return null;
}
