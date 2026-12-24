import { describe, expect, it } from 'vitest';
import { drawWaitingText, stateLine, SWAP_REASON, trustRecord } from '../src/lib/turns';

describe('turns words', () => {
  it('says how a round stands, leaving out empty parts', () => {
    expect(stateLine({ paid: 3, checking: 1, late: 1, due: 2 })).toBe(
      '3 paid · 1 being checked · 1 late · 2 to pay',
    );
    expect(stateLine({ paid: 5, checking: 0, late: 0, due: 0 })).toBe('5 paid');
    expect(stateLine({ paid: 0, checking: 0, late: 2, due: 0 })).toBe('2 late');
  });

  it('explains why the draw cannot be held yet', () => {
    expect(drawWaitingText(['NOT_FULL', 'NOT_ALL_CONFIRMED'])).toBe(
      'The organizer holds the draw once every place is taken and every member has confirmed their place.',
    );
    expect(drawWaitingText(['ALREADY_DRAWN'])).toMatch(/when the Ekub is ready/);
  });

  it('has words for every swap refusal the API gives', () => {
    for (const r of [
      'GROUP_STATE',
      'SAME_MEMBER',
      'NO_TURN_YET',
      'ASK_FOR_AN_EARLIER_TURN',
      'TURNS_CHANGED',
      'PAYOUT_STARTED',
    ])
      expect(SWAP_REASON[r]).toBeTruthy();
  });

  it('spells out a payment record', () => {
    expect(trustRecord({ onTime: 9, late: 1, missed: 0 })).toBe('9 on time, 1 late, 0 missed');
  });
});
