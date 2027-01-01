import { AttestationContext, attesterRole, counterpartyFor, paysOwnShare } from './attesters';

const base: AttestationContext = {
  payerUserId: 'payer',
  organizerUserId: 'org',
  collector: 'RECIPIENT_DIRECT',
  recipientUserId: 'rcpt',
  activeMemberUserIds: ['payer', 'org', 'rcpt', 'other'],
  recordedAt: new Date('2027-01-01T00:00:00Z'),
  now: new Date('2027-01-02T00:00:00Z'),
  escalationDays: 7,
};

describe('tracking attestation counterparty', () => {
  it('the round recipient confirms direct payments; the payer never attests', () => {
    expect(counterpartyFor(base)).toEqual({ userId: 'rcpt', role: 'RECIPIENT' });
    expect(attesterRole(base, 'rcpt')).toBe('RECIPIENT');
    expect(attesterRole(base, 'payer')).toBeNull();
    expect(attesterRole(base, 'org')).toBeNull();
    expect(attesterRole(base, 'other')).toBeNull();
  });

  it('the organizer confirms when the organizer collects', () => {
    const ctx = { ...base, collector: 'ORGANIZER' as const };
    expect(attesterRole(ctx, 'org')).toBe('ORGANIZER');
    expect(attesterRole(ctx, 'rcpt')).toBeNull();
  });

  it('when the recipient pays their own round, the organizer confirms', () => {
    const ctx = { ...base, payerUserId: 'rcpt' };
    expect(counterpartyFor(ctx)).toEqual({ userId: 'org', role: 'ORGANIZER' });
    expect(attesterRole(ctx, 'rcpt')).toBeNull();
  });

  it('the organizer cannot attest their own contribution', () => {
    const ctx = { ...base, collector: 'ORGANIZER' as const, payerUserId: 'org' };
    expect(attesterRole(ctx, 'org')).toBeNull();
    // Nobody else is designated: another active member confirms.
    expect(attesterRole(ctx, 'other')).toBe('RECIPIENT');
    expect(attesterRole({ ...ctx, activeMemberUserIds: ['org'] }, 'other')).toBeNull();
  });

  it('the organizer may tie-break only after the escalation window', () => {
    const late = { ...base, now: new Date('2027-01-08T00:00:00Z') };
    expect(attesterRole(base, 'org')).toBeNull();
    expect(attesterRole(late, 'org')).toBe('ORGANIZER');
    expect(attesterRole({ ...late, payerUserId: 'org', recipientUserId: 'rcpt' }, 'org')).toBeNull();
  });
});

describe('paying your own share', () => {
  it('the organizer paying an organizer-collected Ekub keeps the money: nobody confirms it', () => {
    expect(paysOwnShare({ ...base, collector: 'ORGANIZER', payerUserId: 'org' })).toBe(true);
  });

  it('the round recipient paying their own share when members pay the recipient directly', () => {
    expect(paysOwnShare({ ...base, payerUserId: 'rcpt' })).toBe(true);
  });

  it('anyone paying someone else, and every payment to a company account, is checked', () => {
    expect(paysOwnShare(base)).toBe(false);
    expect(paysOwnShare({ ...base, collector: 'ORGANIZER', payerUserId: 'rcpt' })).toBe(false);
    expect(paysOwnShare({ ...base, collector: 'COMPANY', payerUserId: 'org' })).toBe(false);
    // Before the order is set there is no recipient yet.
    expect(paysOwnShare({ ...base, recipientUserId: null })).toBe(false);
  });
});
