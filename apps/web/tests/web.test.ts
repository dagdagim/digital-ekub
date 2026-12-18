import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allowedPath } from '@digital-ekub/web-kit/server';
// @ts-expect-error plain ESM script without types
import { readContract, render } from '@digital-ekub/web-kit/gen-operations';
import { bff } from '@/lib/bff';
import { CONTRIBUTION_ACTIONS, GROUP_ACTIONS, OPERATIONS, PAYOUT_ACTIONS } from '@/lib/operations';
import { loginForm, newPinForm, phone, resetPinForm } from '@/lib/schemas';

const seg = (p: string) => p.split('/');

describe('customer BFF allow-list', () => {
  it('forwards the customer API', () => {
    for (const p of [
      'api/v1/ekubs',
      'api/v1/users/me',
      'api/v1/auth/step-up',
      'api/v1/auth/sessions',
      'api/v1/auth/logout-all',
    ]) {
      expect(allowedPath(bff, seg(p)), p).toBe(p);
    }
  });

  it('never forwards staff, development, webhook or token endpoints', () => {
    for (const p of [
      'api/v1/admin/users',
      'api/v1/dev/sms-sink',
      'api/v1/health/ready',
      'api/v1/payments/webhooks/sandbox',
      'api/v1/auth/login',
      'api/v1/auth/refresh',
      'api/v1/auth/verify-otp',
      'api/v1/auth/register/complete',
      'api/v1/auth/pin/reset/complete',
      'api/v1/auth/login/device-verified',
    ]) {
      expect(allowedPath(bff, seg(p)), p).toBeNull();
    }
  });
});

describe('operation registry', () => {
  it('is up to date with the API contract', () => {
    const current = readFileSync(new URL('../src/generated/operations.json', import.meta.url), 'utf8');
    expect(current.replace(/\r\n/g, '\n')).toBe(render(readContract(), 'web'));
  });

  it('holds no staff or token operations', () => {
    const keys = Object.keys(OPERATIONS);
    expect(keys.some((k) => k.includes('/admin/'))).toBe(false);
    expect(keys).not.toContain('POST /api/v1/auth/refresh');
    expect(keys).not.toContain('POST /api/v1/auth/login');
  });

  it('maps every action the screens offer to an existing operation', () => {
    for (const a of [
      ...Object.values(GROUP_ACTIONS),
      ...Object.values(CONTRIBUTION_ACTIONS),
      ...Object.values(PAYOUT_ACTIONS),
    ]) {
      expect(OPERATIONS[a.op], a.op).toBeDefined();
    }
  });

  it('offers a form for every group action the API can return', () => {
    // From apps/api group-view.ts; VIEW_* and list-style actions are tabs, not forms.
    const fromApi = [
      'CONFIRM',
      'EXIT',
      'EDIT_DETAILS',
      'POST_ANNOUNCEMENT',
      'INVITE',
      'SUBMIT',
      'ASSIGN_POSITIONS',
      'CANCEL',
      'ACTIVATE',
      'PROPOSE_RULE_CHANGE',
    ];
    for (const a of fromApi) expect(GROUP_ACTIONS[a], a).toBeDefined();
  });
});

describe('sign-in validation', () => {
  it('normalises Ethiopian mobile numbers', () => {
    expect(phone.parse('0911 234 567')).toBe('+251911234567');
    expect(phone.parse('+251-711-234-567')).toBe('+251711234567');
    expect(phone.parse('911234567')).toBe('+251911234567');
    expect(phone.safeParse('0111234567').success).toBe(false);
    expect(phone.safeParse('12345').success).toBe(false);
  });

  it('requires a 6-digit PIN', () => {
    expect(loginForm.safeParse({ phone: '0911234567', pin: '123456' }).success).toBe(true);
    expect(loginForm.safeParse({ phone: '0911234567', pin: '12345' }).success).toBe(false);
    expect(loginForm.safeParse({ phone: '0911234567', pin: '12345a' }).success).toBe(false);
  });

  it('checks the repeated PIN and the terms', () => {
    expect(newPinForm.safeParse({ pin: '482913', confirm: '482913', acceptTerms: true }).success).toBe(true);
    expect(newPinForm.safeParse({ pin: '482913', confirm: '482914', acceptTerms: true }).success).toBe(false);
    expect(newPinForm.safeParse({ pin: '482913', confirm: '482913', acceptTerms: false }).success).toBe(
      false,
    );
    expect(resetPinForm.safeParse({ pin: '482913', confirm: '482913' }).success).toBe(true);
  });
});
