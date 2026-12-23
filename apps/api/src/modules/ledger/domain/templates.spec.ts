import fc from 'fast-check';
import { Money } from '../../../common/money/money';
import { bookOf } from './accounts';
import * as T from './templates';

const uuid = fc.uuid();
const amount = fc.bigInt({ min: 1n, max: 10_000_000_000n }).map((s) => Money.ofSantim(s));
const optionalFee = fc.oneof(fc.constant(Money.zero()), amount);
const provider = fc.constantFrom('SANDBOX', 'TELEBIRR', 'MPESA_ET');

/** Every template, driven by random inputs. */
const anyJournal: fc.Arbitrary<T.JournalDraft> = fc.oneof(
  fc
    .record({ paymentId: uuid, provider, groupId: uuid, amount, fee: optionalFee })
    .map((p) => T.contributionReceived(p)),
  fc.record({ paymentId: uuid, provider, groupId: uuid, amount }).map((p) => T.lateFeeReceived(p)),
  fc.record({ payoutId: uuid, provider, groupId: uuid, amount }).map((p) => T.payoutReserved(p)),
  fc.record({ payoutId: uuid, provider, groupId: uuid, amount }).map((p) => T.payoutSettled(p)),
  fc.record({ payoutId: uuid, provider, groupId: uuid, amount }).map((p) => T.payoutReleased(p)),
  fc.record({ reconRecordId: uuid, provider, amount }).map((p) => T.providerFee(p)),
  fc
    .record({ key: uuid, sourceId: uuid, provider, amount })
    .map((p) => T.suspenseReceipt({ ...p, reason: 'AMOUNT_MISMATCH' })),
  fc.record({ approvalId: uuid, groupId: uuid, amount }).map((p) => T.suspenseResolution(p)),
  fc
    .record({ refundId: uuid, provider, groupId: uuid, amount, fromSuspense: fc.boolean() })
    .map((p) => T.refundReserved({ ...p, from: p.fromSuspense ? 'SUSPENSE' : { groupId: p.groupId } })),
  fc.record({ refundId: uuid, provider, amount }).map((p) => T.refundSettled(p)),
  fc
    .record({ paymentId: uuid, provider, net: amount, tax: optionalFee })
    .map((p) => T.subscriptionPayment(p)),
  fc.record({ contributionId: uuid, groupId: uuid, amount }).map((p) => T.offplatformContribution(p)),
  fc.record({ payoutId: uuid, groupId: uuid, amount }).map((p) => T.offplatformPayout(p)),
  fc.record({ contributionId: uuid, groupId: uuid, amount }).map((p) => T.companyDeposit(p)),
  fc
    .record({
      payoutId: uuid,
      groupId: uuid,
      net: amount,
      serviceFee: optionalFee,
      lateFeeShare: optionalFee,
      guaranteeFund: optionalFee,
    })
    .map((p) =>
      T.companyPayout({ ...p, gross: p.net.add(p.serviceFee).add(p.lateFeeShare).add(p.guaranteeFund) }),
    ),
  fc.record({ manualPaymentId: uuid, amount, featured: fc.boolean(), taxed: fc.boolean() }).map((p) =>
    T.companyRevenueReceipt({
      manualPaymentId: p.manualPaymentId,
      amount: p.amount,
      tax: p.taxed ? p.amount : undefined,
      purpose: p.featured ? 'FEATURED_LISTING' : 'SUBSCRIPTION_INVOICE',
    }),
  ),
  fc.record({ approvalId: uuid, groupId: uuid, amount }).map((p) => T.guaranteeCover(p)),
  fc.record({ approvalId: uuid, groupId: uuid, amount }).map((p) => T.guaranteeCoverMemo(p)),
);

describe('journal templates (LED-01)', () => {
  it('every template balances, has ≥ 2 positive lines and stays in one book', () => {
    fc.assert(
      fc.property(anyJournal, (j) => {
        expect(T.imbalance(j.lines)).toBe(0n);
        expect(j.lines.length).toBeGreaterThanOrEqual(2);
        for (const l of j.lines) {
          expect(l.amount.isPositive()).toBe(true);
          expect(bookOf(l.accountCode)).toBe(j.book);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('a reversal mirrors every line and still balances', () => {
    fc.assert(
      fc.property(anyJournal, uuid, (j, id) => {
        const r = T.reversalOf({
          id,
          book: j.book,
          sourceType: 'X',
          sourceId: id,
          groupId: null,
          lines: j.lines,
          reason: 'test',
        });
        expect(r.type).toBe('REVERSAL');
        expect(r.idempotencyKey).toBe(`reversal:${id}`);
        expect(T.imbalance(r.lines)).toBe(0n);
        r.lines.forEach((l, i) => {
          expect(l.accountCode).toBe(j.lines[i]!.accountCode);
          expect(l.amount.equals(j.lines[i]!.amount)).toBe(true);
          expect(l.direction).not.toBe(j.lines[i]!.direction);
        });
      }),
    );
  });

  it('member money never touches revenue: contribution principal goes to the pool, fees separately', () => {
    const j = T.contributionReceived({
      paymentId: 'p',
      provider: 'SANDBOX',
      groupId: 'g',
      amount: Money.parse('1000.00'),
      fee: Money.parse('5.00'),
    });
    expect(j.lines.map((l) => [l.accountCode, l.direction, l.amount.toDecimalString()])).toEqual([
      ['CUSTODY:ASSET:PROVIDER_CLEARING:SANDBOX', 'DEBIT', '1005.00'],
      ['CUSTODY:LIABILITY:GROUP_POOL:g', 'CREDIT', '1000.00'],
      ['CUSTODY:REVENUE:SERVICE_FEES', 'CREDIT', '5.00'],
    ]);
    expect(
      T.contributionReceived({
        paymentId: 'p',
        provider: 'SANDBOX',
        groupId: 'g',
        amount: Money.parse('1.00'),
      }).lines,
    ).toHaveLength(2);
  });

  it('the worked example (docs/08 §10) returns every balance to zero', () => {
    const balances = new Map<string, bigint>();
    const apply = (j: T.JournalDraft) => {
      for (const l of j.lines) {
        const sign = l.direction === 'DEBIT' ? 1n : -1n;
        balances.set(l.accountCode, (balances.get(l.accountCode) ?? 0n) + sign * l.amount.santim);
      }
    };
    const c = Money.parse('1000.00');
    for (const id of ['a', 'b', 'k'])
      apply(T.contributionReceived({ paymentId: id, provider: 'SANDBOX', groupId: 'g', amount: c }));
    apply(T.payoutReserved({ payoutId: 'x', provider: 'SANDBOX', groupId: 'g', amount: c.multiply(3) }));
    apply(T.payoutSettled({ payoutId: 'x', provider: 'SANDBOX', groupId: 'g', amount: c.multiply(3) }));
    expect([...balances.values()].every((v) => v === 0n)).toBe(true);
  });

  it('idempotency keys follow the documented scheme', () => {
    const m = Money.parse('1.00');
    expect(T.payoutReserved({ payoutId: 'x', provider: 'P', groupId: 'g', amount: m }).idempotencyKey).toBe(
      'payout-reserve:x',
    );
    expect(T.payoutSettled({ payoutId: 'x', provider: 'P', groupId: 'g', amount: m }).idempotencyKey).toBe(
      'payout-settle:x',
    );
    expect(T.payoutReleased({ payoutId: 'x', provider: 'P', groupId: 'g', amount: m }).idempotencyKey).toBe(
      'payout-release:x',
    );
    expect(T.offplatformContribution({ contributionId: 'c', groupId: 'g', amount: m }).idempotencyKey).toBe(
      'offplatform:c',
    );
    expect(
      T.subscriptionPayment({ paymentId: 'p', provider: 'P', net: m, tax: Money.zero() }).idempotencyKey,
    ).toBe('subscription:p');
  });
});
