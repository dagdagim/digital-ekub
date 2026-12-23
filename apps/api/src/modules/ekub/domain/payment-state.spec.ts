import { paymentState, stateCounts } from './payment-state';

describe('the paid / checking / late label each member sees in a round', () => {
  it('maps every obligation status to one plain label', () => {
    expect(paymentState('SETTLED')).toBe('PAID');
    expect(paymentState('PROCESSING')).toBe('CHECKING');
    expect(paymentState('OVERDUE')).toBe('LATE');
    expect(paymentState('DEFAULTED')).toBe('LATE');
    expect(paymentState('DUE')).toBe('DUE');
    expect(paymentState('SCHEDULED')).toBe('UPCOMING');
    expect(paymentState('WAIVED')).toBe('EXCUSED');
    expect(paymentState('CANCELLED')).toBeNull();
  });

  it('counts a round at a glance; an excused member counts as paid, a cancelled one not at all', () => {
    expect(
      stateCounts([
        { status: 'SETTLED', count: 5 },
        { status: 'WAIVED', count: 1 },
        { status: 'PROCESSING', count: 2 },
        { status: 'OVERDUE', count: 1 },
        { status: 'DEFAULTED', count: 1 },
        { status: 'DUE', count: 3 },
        { status: 'CANCELLED', count: 4 },
      ]),
    ).toEqual({ paid: 6, checking: 2, late: 2, due: 3 });
  });
});
