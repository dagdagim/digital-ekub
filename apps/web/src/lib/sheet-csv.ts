/**
 * The organizer's payment table as a CSV file that Excel opens as a grid: one row per member, one
 * column per round (a column per payment when members pay several times a round), a total per
 * round at the bottom. Pure, so it is tested without a browser.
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
  /** Which of the round's payments (1 when members pay once a round). */
  installmentNumber?: number;
  dueAt?: string;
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
  /** Several payments a round: the column of payment `i` of round `n`. */
  payment?: (n: number, i: number, due: string) => string;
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

export function sheetCsv(
  rounds: CsvRound[],
  members: CsvMember[],
  cells: CsvCell[],
  w: CsvWords,
  paymentsPerRound = 1,
): string {
  const k = Math.max(1, paymentsPerRound);
  const at = new Map(cells.map((c) => [`${c.membershipId}:${c.roundNumber}:${c.installmentNumber ?? 1}`, c]));
  const cols = rounds.flatMap((r) => Array.from({ length: k }, (_, i) => ({ r, i: i + 1 })));
  const dueOf = (r: CsvRound, i: number) =>
    cells.find((c) => c.roundNumber === r.roundNumber && (c.installmentNumber ?? 1) === i)?.dueAt ?? r.dueAt;
  const lines: string[][] = [
    [
      w.member,
      w.turn,
      ...cols.map(({ r, i }) =>
        k > 1 && w.payment
          ? w.payment(r.roundNumber, i, w.date(dueOf(r, i)))
          : w.round(r.roundNumber, w.date(r.dueAt)),
      ),
    ],
    ...members.map((m) => [
      m.displayName,
      m.position === null ? '' : String(m.position),
      ...cols.map(({ r, i }) => cellText(at.get(`${m.membershipId}:${r.roundNumber}:${i}`), w)),
    ]),
    [
      w.confirmed,
      '',
      // The round's total sits under its last payment.
      ...cols.map(({ r, i }) =>
        i === k ? `${r.confirmed.amount} / ${r.expected.amount} ${r.expected.currency}` : '',
      ),
    ],
  ];
  // The byte-order mark makes Excel read Amharic and Afaan Oromo names as UTF-8.
  return '\uFEFF' + lines.map((l) => l.map(csvField).join(',')).join('\r\n') + '\r\n';
}
