import { describe, expect, it } from 'vitest';
import { buildBody, fieldsOf, FormError, prefillValues } from '@digital-ekub/web-kit/forms';
import { cellText, formatMoney, tone } from '@digital-ekub/web-kit/format';
import { operation } from '@/lib/operations';

describe('forms from request schemas', () => {
  const resolve = fieldsOf(operation('POST /api/v1/admin/disputes/{id}/resolve').body);

  it('maps schema types to inputs', () => {
    const byName = Object.fromEntries(resolve.map((f) => [f.name, f]));
    expect(byName.outcome).toMatchObject({
      kind: 'select',
      required: true,
      options: ['RESOLVED', 'REJECTED'],
    });
    expect(byName.summary?.kind).toBe('textarea');
    expect(byName.refund?.kind).toBe('group');
    expect(byName.refund?.children?.map((c) => c.name)).toContain('refund.amount');
  });

  it('builds a body, leaving out empty optional fields and groups', () => {
    const body = buildBody(resolve, {
      outcome: 'RESOLVED',
      resolutionCode: 'PAYMENT_CONFIRMED',
      summary: 'Payment was found on the provider statement.',
      'refund.amount': '',
    });
    expect(body).toEqual({
      outcome: 'RESOLVED',
      resolutionCode: 'PAYMENT_CONFIRMED',
      summary: 'Payment was found on the provider statement.',
    });
  });

  it('includes a nested group once one of its fields is filled', () => {
    const body = buildBody(resolve, {
      outcome: 'RESOLVED',
      resolutionCode: 'X',
      summary: 'Refunding the duplicate charge.',
      'refund.amount': '150.00',
      'refund.reasonCode': 'DUPLICATE',
    });
    expect(body.refund).toEqual({ amount: '150.00', reasonCode: 'DUPLICATE' });
  });

  it('keeps money amounts as strings', () => {
    const body = buildBody(resolve, {
      outcome: 'RESOLVED',
      resolutionCode: 'X',
      summary: 'xxxxxxxxxxxx',
      'refund.amount': '0.10',
      'refund.reasonCode': 'R',
    });
    expect((body.refund as { amount: unknown }).amount).toBe('0.10');
  });

  it('reports a missing required field', () => {
    expect(() => buildBody(resolve, { outcome: 'RESOLVED' })).toThrow(FormError);
  });

  it('parses JSON fields and prefills them from a row', () => {
    const fields = fieldsOf(operation('PUT /api/v1/admin/config/{key}').body);
    const values = prefillValues(
      fields,
      { value: { paused: false }, version: 3 },
      { value: 'value', expectedVersion: 'version' },
    );
    expect(values).toEqual({ value: JSON.stringify({ paused: false }, null, 2), expectedVersion: '3' });
    expect(buildBody(fields, { ...values, reason: 'Resume payouts after incident' })).toEqual({
      value: { paused: false },
      expectedVersion: 3,
      reason: 'Resume payouts after incident',
    });
    expect(() => buildBody(fields, { value: '{bad', reason: 'xxxxxx' })).toThrow('Must be valid JSON');
  });

  it('leaves an untouched optional checkbox unset', () => {
    const fields = [
      {
        name: 'flag',
        label: 'Flag',
        kind: 'checkbox' as const,
        required: false,
        schema: { type: 'boolean' },
      },
    ];
    expect(buildBody(fields, {})).toEqual({});
    expect(buildBody(fields, { flag: true })).toEqual({ flag: true });
  });
});

describe('formatting', () => {
  it('formats money without floating point', () => {
    expect(formatMoney({ amount: '1234567.05', currency: 'ETB' })).toBe('1,234,567.05 ETB');
    expect(formatMoney({ amount: '-50.00', currency: 'ETB' })).toBe('-50.00 ETB');
  });

  it('renders cells', () => {
    expect(cellText(null)).toBe('—');
    expect(cellText(true)).toBe('yes');
    expect(cellText({ amount: '10.00', currency: 'ETB' })).toBe('10.00 ETB');
    expect(cellText('2026-01-01T09:00:00.000Z')).toBe('01 Jan 2026, 12:00');
  });

  it('colours statuses', () => {
    expect(tone('COMPLETED')).toBe('good');
    expect(tone('FAILED')).toBe('bad');
    expect(tone('PENDING_APPROVAL')).toBe('warn');
    expect(tone('hello')).toBeNull();
  });
});
