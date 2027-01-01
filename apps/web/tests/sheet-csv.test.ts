import { describe, expect, it } from 'vitest';
import { csvField, sheetCsv, type CsvWords } from '@/lib/sheet-csv';

const ETB = (amount: string) => ({ amount, currency: 'ETB' });
const words: CsvWords = {
  member: 'Member',
  turn: 'Turn',
  round: (n, due) => `Round ${n}, pay by ${due}`,
  state: (s) => ({ PAID: 'Paid', CHECKING: 'Being checked', DUE: 'Not paid' })[s] ?? s,
  id: 'ID',
  by: (name) => `checked by ${name}`,
  confirmed: 'Confirmed',
  date: (iso) => iso.slice(0, 10),
};

describe('the payment table as a file for Excel', () => {
  it('has a row per member, a column per round and the totals, with a BOM for Amharic names', () => {
    const csv = sheetCsv(
      [
        { roundNumber: 1, dueAt: '2026-12-01T15:00:00Z', expected: ETB('1000.00'), confirmed: ETB('500.00') },
        { roundNumber: 2, dueAt: '2026-12-08T15:00:00Z', expected: ETB('1000.00'), confirmed: ETB('0.00') },
      ],
      [
        { membershipId: 'a', displayName: 'አበበ ከበደ', position: 1 },
        { membershipId: 'b', displayName: 'Chaltu, Gemechu', position: 2 },
      ],
      [
        {
          roundNumber: 1,
          membershipId: 'a',
          state: 'PAID',
          amount: ETB('500.00'),
          amountDue: ETB('500.00'),
          paidAt: '2026-12-01T09:30:00Z',
          externalReference: 'cb12xy',
          confirmedBy: { displayName: 'Sara T.' },
        },
        {
          roundNumber: 1,
          membershipId: 'b',
          state: 'CHECKING',
          amount: ETB('500.00'),
          amountDue: ETB('500.00'),
          paidAt: '2026-12-01T10:00:00Z',
          externalReference: null,
          confirmedBy: null,
        },
        {
          roundNumber: 2,
          membershipId: 'a',
          state: 'DUE',
          amount: null,
          amountDue: ETB('500.00'),
          paidAt: null,
          externalReference: null,
          confirmedBy: null,
        },
      ],
      words,
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toEqual([
      'Member,Turn,"Round 1, pay by 2026-12-01","Round 2, pay by 2026-12-08"',
      'አበበ ከበደ,1,Paid | 500.00 ETB | 2026-12-01 | ID CB12XY | checked by Sara T.,Not paid',
      '"Chaltu, Gemechu",2,Being checked | 500.00 ETB | 2026-12-01,',
      'Confirmed,,500.00 / 1000.00 ETB,0.00 / 1000.00 ETB',
    ]);
  });

  it('has a column per payment when members pay several times a round', () => {
    const cell = (i: number, state: string) => ({
      roundNumber: 1,
      installmentNumber: i,
      dueAt: `2026-12-0${i}T15:00:00Z`,
      membershipId: 'a',
      state,
      amount: null,
      amountDue: ETB('500.00'),
      paidAt: null,
      externalReference: null,
      confirmedBy: null,
    });
    const csv = sheetCsv(
      [{ roundNumber: 1, dueAt: '2026-12-02T15:00:00Z', expected: ETB('2000.00'), confirmed: ETB('0.00') }],
      [{ membershipId: 'a', displayName: 'Abebe', position: 1 }],
      [cell(1, 'DUE'), cell(2, 'UPCOMING')],
      { ...words, payment: (n, i, due) => `Round ${n}, week ${i}, pay by ${due}` },
      2,
    );
    expect(csv.slice(1).trimEnd().split('\r\n')).toEqual([
      'Member,Turn,"Round 1, week 1, pay by 2026-12-01","Round 1, week 2, pay by 2026-12-02"',
      'Abebe,1,Not paid,UPCOMING',
      'Confirmed,,,0.00 / 2000.00 ETB',
    ]);
  });

  it('never lets a cell run as a formula in Excel', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('+251911')).toBe("'+251911");
    expect(csvField('plain')).toBe('plain');
  });
});
