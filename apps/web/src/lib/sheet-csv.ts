/**
 * The organizer's payment table as a CSV file that Excel opens as a grid: one row per member, one
 * column per round, a total per round at the bottom. Pure, so it is tested without a browser.
 */

export interface CsvMoney {
  amount: string;
  currency: string;
}
export interface CsvRound {
  roundNumber: number;
  dueAt: string;
  expected: CsvMoney;
  confirmed: CsvMoney;
}
export interface CsvMember {
  membershipId: string;
  displayName: string;
  position: number | null;
}
export interface CsvCell {
  roundNumber: number;
  membershipId: string;
  state: string;
  amount: CsvMoney | null;
  amountDue: CsvMoney;
  paidAt: string | null;
  externalReference: string | null;
  confirmedBy: { displayName: string | null } | null;
}
export interface CsvWords {
  member: string;
  turn: string;
  round: (n: number, due: string) => string;
  state: (s: string) => string;
  id: string;
  by: (name: string) => string;
  confirmed: string;
  date: (iso: string) => string;
}

/** Quotes a field when it needs it, and stops Excel reading "=…" as a formula. */
export function csvField(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function cellText(c: CsvCell | undefined, w: CsvWords): string {
  if (!c) return '';
  const parts = [w.state(c.state)];
  if (c.amount) parts.push(`${c.amount.amount} ${c.amount.currency}`);
  if (c.paidAt) parts.push(w.date(c.paidAt));
  if (c.externalReference) parts.push(`${w.id} ${c.externalReference.toUpperCase()}`);
  if (c.state === 'PAID' && c.confirmedBy?.displayName) parts.push(w.by(c.confirmedBy.displayName));
  return parts.join(' | ');
}

export function sheetCsv(rounds: CsvRound[], members: CsvMember[], cells: CsvCell[], w: CsvWords): string {
  const at = new Map(cells.map((c) => [`${c.membershipId}:${c.roundNumber}`, c]));
  const lines: string[][] = [
    [w.member, w.turn, ...rounds.map((r) => w.round(r.roundNumber, w.date(r.dueAt)))],
    ...members.map((m) => [
      m.displayName,
      m.position === null ? '' : String(m.position),
      ...rounds.map((r) => cellText(at.get(`${m.membershipId}:${r.roundNumber}`), w)),
    ]),
    [
      w.confirmed,
      '',
      ...rounds.map((r) => `${r.confirmed.amount} / ${r.expected.amount} ${r.expected.currency}`),
    ],
  ];
  // The byte-order mark makes Excel read Amharic and Afaan Oromo names as UTF-8.
  return '\uFEFF' + lines.map((l) => l.map(csvField).join(',')).join('\r\n') + '\r\n';
}
