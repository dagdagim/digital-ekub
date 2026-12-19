import { describe, expect, it } from 'vitest';
import { applyCopy, fieldsOf, initialAnswers, labelOf, type FormCopy } from '../src/ui/forms';
import type { JsonSchema } from '../src/ui/operations';

describe('labels', () => {
  it('turns field names into words', () => {
    expect(labelOf('rules.contributionDeadline')).toBe('Contribution deadline');
    expect(labelOf('reason_code')).toBe('Reason code');
  });

  it('keeps initialisms in capitals and names a masked field after what it holds', () => {
    expect(labelOf('kycLevel')).toBe('KYC level');
    expect(labelOf('slaDueAt')).toBe('SLA due at');
    expect(labelOf('groupId')).toBe('Group ID');
    expect(labelOf('memberIds')).toBe('Member IDs');
    expect(labelOf('phoneMasked')).toBe('Phone');
    expect(labelOf('masked')).toBe('Masked');
  });
});

describe('wording a generated form', () => {
  const schema = {
    type: 'object',
    required: ['provider', 'agreementHash'],
    properties: {
      provider: { type: 'string', description: 'Provider code' },
      agreementHash: { type: 'string' },
      groupId: { type: 'string', format: 'uuid' },
      metadata: { type: 'object' },
      note: { type: 'string', description: 'Free text, stored as is' },
      returnUrl: { type: 'string', format: 'uri' },
    },
  } as JsonSchema;
  const copy: FormCopy = {
    fields: {
      provider: { label: 'Pay with', options: [['TELEBIRR', 'telebirr']], initial: 'TELEBIRR' },
      note: { hint: 'Anything we should know', initial: () => 'now' },
    },
  };

  it('asks a customer only what they can answer, in words', () => {
    const out = applyCopy(fieldsOf(schema), { copy, given: { agreementHash: 'abc' }, plain: true });
    expect(out.map((f) => f.name)).toEqual(['provider', 'note']);
    expect(out[0]).toMatchObject({
      label: 'Pay with',
      kind: 'select',
      options: ['TELEBIRR'],
      optionLabels: { TELEBIRR: 'telebirr' },
      description: undefined,
    });
    expect(out[1]?.description).toBe('Anything we should know');
  });

  it('never drops a required field the page did not answer', () => {
    const out = applyCopy(fieldsOf(schema), { plain: true });
    expect(out.map((f) => f.name)).toContain('agreementHash');
  });

  it('leaves the staff form as the API describes it', () => {
    const out = applyCopy(fieldsOf(schema), { plain: false });
    expect(out).toHaveLength(6);
    expect(out[0]?.description).toBe('Provider code');
  });

  it('collects the starting answers', () => {
    expect(initialAnswers(copy)).toEqual({ provider: 'TELEBIRR', note: 'now' });
    expect(initialAnswers(undefined)).toEqual({});
  });
});
