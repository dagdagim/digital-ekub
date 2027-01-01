import { describe, expect, it } from 'vitest';
import {
  addisDate,
  agreementText,
  apiErrors,
  check,
  emptyDraft,
  fromGroup,
  outlook,
  toAmount,
  toBody,
  type Draft,
} from '@/lib/ekub-draft';

const NOW = Date.parse('2026-12-19T22:30:00Z'); // already the 20th in Addis Ababa

const filled = (over: Partial<Draft> = {}): Draft => {
  const d = { ...emptyDraft(NOW), name: 'Merkato Traders', amount: '2,500', members: '12', ...over };
  return { ...d, agreement: over.agreement ?? agreementText(d) };
};

describe('the create form', () => {
  it('counts days in Addis Ababa', () => {
    expect(addisDate(0, NOW)).toBe('2026-12-20');
    expect(addisDate(1, NOW)).toBe('2026-12-21');
  });

  it('reads amounts the way people type them', () => {
    expect(toAmount('2,500')).toBe('2500.00');
    expect(toAmount(' 10 000.5 ')).toBe('10000.50');
    expect(toAmount('0075')).toBe('75.00');
    for (const bad of ['', '-5', '1.234', '2500 birr']) expect(toAmount(bad)).toBeNull();
  });

  it('shows what the answers add up to', () => {
    expect(outlook(filled({ startDate: '2027-01-04', payWithinDays: '2' }))).toEqual({
      pot: { amount: '30000.00', currency: 'ETB' },
      members: 12,
      paymentsPerRound: 1,
      firstDeadline: '2027-01-06',
      lastRound: '2027-03-22',
    });
    // Weekly payments, the pot every 4 weeks: 4 times the pot, and 12 rounds take 44 weeks to start.
    const four = outlook(filled({ startDate: '2027-01-04', payWithinDays: '2', paymentsPerRound: '4' }));
    expect(four.pot).toEqual({ amount: '120000.00', currency: 'ETB' });
    expect(four.lastRound).toBe('2027-11-08');
    // The 31st becomes the last day of a shorter month, not the start of the next.
    expect(outlook(filled({ frequency: 'MONTHLY', startDate: '2027-01-31', members: '2' })).lastRound).toBe(
      '2027-02-28',
    );
    expect(outlook(emptyDraft(NOW)).pot).toBeNull();
  });

  it('writes the agreement from the answers, the fee included', () => {
    const text = agreementText(filled({ lateFee: 'FIXED', lateFeeAmount: '1000' }));
    expect(text).toContain('12 members');
    expect(text).toContain('2,500 birr every week');
    expect(text).toContain('A late payment costs 1,000 birr more.');
    expect(agreementText(emptyDraft(NOW))).toBe('');
  });

  it('names every problem beside its field, and none when the form is complete', () => {
    expect(check(filled(), NOW)).toEqual({});
    expect(Object.keys(check(emptyDraft(NOW), NOW))).toEqual(['name', 'amount', 'members', 'agreement']);
    expect(check(filled({ startDate: '2026-12-20' }), NOW)).toHaveProperty('startDate');
    expect(check(filled({ frequency: 'DAILY', payWithinDays: '1' }), NOW)).toHaveProperty('payWithinDays');
    expect(check(filled({ lateFee: 'BASIS_POINTS' }), NOW)).toHaveProperty('lateFeePercent');
    expect(check(filled({ members: '1' }), NOW)).toHaveProperty('members');
  });

  it('sends rules the API accepts', () => {
    const body = toBody(filled({ lateFee: 'BASIS_POINTS', lateFeePercent: '2.5' }));
    expect(body.rules).toMatchObject({
      contributionAmount: '2500.00',
      maxMembers: 12,
      deadline: { offsetDays: 2, localTime: '18:00' },
      contributionCollector: 'RECIPIENT_DIRECT',
      lateFee: { type: 'BASIS_POINTS', basisPoints: 250 },
    });
    // Money that goes through a provider is always collected by the platform.
    expect(toBody(filled({ operatingMode: 'PROVIDER_COLLECTED' })).rules.contributionCollector).toBe(
      'PLATFORM',
    );
  });

  it('puts API errors on the answers they are about', () => {
    expect(
      apiErrors([
        { field: 'rules.maxMembers', code: 'PLAN_LIMIT' },
        { field: 'rules.contributionAmount', code: 'NEW_CODE', message: 'Too much' },
        { field: 'somethingElse', code: 'REQUIRED' },
      ]),
    ).toEqual({ members: 'Your plan does not allow this many members', amount: 'Too much' });
  });

  it('opens an existing Ekub with its own answers', () => {
    const d = filled({
      lateFee: 'FIXED',
      lateFeeAmount: '50',
      description: 'Shop rent',
      goalName: 'School fees',
      goalAmount: '12000',
    });
    const { rules, goal, ...about } = toBody(d);
    const { contributionAmount, payTo: _sent, ...rest } = rules;
    const back = fromGroup({
      ...about,
      goal: goal ? { name: goal.name, amount: { amount: goal.amount } } : null,
      description: about.description ?? null,
      rules: {
        ...rest,
        contribution: { amount: contributionAmount },
        lateFee: { type: 'FIXED', amount: { amount: '50.00' } },
        membershipRequirements: { minAge: 18 },
      },
    });
    expect(toBody(back)).toEqual(toBody(d));
  });

  it('makes a goal Ekub when both goal answers are given', () => {
    const d = filled({ goalName: 'School fees', goalAmount: '12,000' });
    expect(check(d, NOW)).toEqual({});
    expect(toBody(d).goal).toEqual({ name: 'School fees', amount: '12000.00' });
    expect(check(filled({ goalName: 'School fees' }), NOW).goalAmount).toBe(
      'Enter the target in birr, like 12000',
    );
    expect(check(filled({ goalAmount: '500' }), NOW).goalName).toBe(
      'Say what it is for, in at least 3 letters',
    );
    // No goal: nothing is sent; emptying the goal of an Ekub that had one removes it.
    expect(toBody(filled()).goal).toBeUndefined();
    expect(toBody(filled({ hadGoal: true })).goal).toBeNull();
  });

  it('lets a public Ekub pay only Digital Ekub, and sends how many payments make a round', () => {
    expect(check(filled({ visibility: 'PUBLIC', collector: 'ORGANIZER' }), NOW)).toHaveProperty('collector');
    expect(check(filled({ visibility: 'PUBLIC', collector: 'COMPANY' }), NOW)).not.toHaveProperty('collector');
    expect(check(filled({ paymentsPerRound: '13' }), NOW)).toHaveProperty('paymentsPerRound');
    expect(toBody(filled({ paymentsPerRound: '4' })).rules.paymentsPerRound).toBe(4);
  });

  it('asks an organizer who collects which account members pay into', () => {
    const d = filled({ collector: 'ORGANIZER' });
    expect(check(d, NOW).payToAccountId).toBe('Choose the account members pay into');
    const picked = { ...d, payToAccountId: '0190f3f0-0000-7000-8000-000000000001' };
    expect(check(picked, NOW)).toEqual({});
    expect(toBody(picked).rules.payTo).toEqual({ payoutAccountId: picked.payToAccountId });
    // Paying whoever's turn it is needs no account, and none is sent.
    expect(toBody({ ...picked, collector: 'RECIPIENT_DIRECT' }).rules.payTo).toBeUndefined();
    // Editing keeps the account already chosen.
    const editing = { ...d, currentPayTo: 'Abebe Kebede · +2519****4567' };
    expect(check(editing, NOW)).toEqual({});
    expect(toBody(editing).rules.payTo).toBeUndefined();
  });
});
