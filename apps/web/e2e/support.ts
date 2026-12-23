import { createHmac, randomInt } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3200';
export const API_URL = process.env.API_URL ?? 'http://localhost:3000';
export const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:3100';

/** Staff account for the admin steps (never printed). */
export const staff = {
  email: process.env.E2E_STAFF_EMAIL ?? '',
  password: process.env.E2E_STAFF_PASSWORD ?? '',
  totpSecret: process.env.E2E_STAFF_TOTP_SECRET ?? '',
};
export const hasStaff = Boolean(staff.email && staff.password && staff.totpSecret);

export function newPhone(): string {
  return `+2519${randomInt(10_000_000, 99_999_999)}`;
}

/** A PIN the API accepts: no repeated or sequential digits. */
export function newPin(): string {
  for (;;) {
    const p = String(randomInt(100_000, 999_999));
    if (!/(\d)\1/.test(p) && !'0123456789 9876543210'.includes(p.slice(0, 3))) return p;
  }
}

/** The newest 6-digit code sent to the phone, from the development SMS sink. */
export async function smsCode(request: APIRequestContext, phone: string, previous?: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await request.get(`${API_URL}/api/v1/dev/sms-sink`, { params: { phone } });
    if (res.ok()) {
      const items = ((await res.json()) as { data?: { body: string }[] }).data ?? [];
      const code = items.map((m) => /\b(\d{6})\b/.exec(m.body)?.[1]).find(Boolean);
      if (code && code !== previous) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('no SMS code arrived (is the worker running?)');
}

/** RFC 6238 code for the staff authenticator. */
export function totp(secretBase32: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secretBase32.replace(/=+$/, '').toUpperCase())
    bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Registers a customer in the browser: phone → SMS code → PIN and terms. */
export async function register(page: Page, request: APIRequestContext, phone: string, pin: string) {
  await page.goto('/register');
  await page.getByLabel('Phone number').fill(phone.replace('+251', '0'));
  await page.getByRole('button', { name: /create|continue|register/i }).click();
  await page.getByLabel('SMS code').fill(await smsCode(request, phone));
  await page.getByRole('button', { name: 'Verify' }).click();
  await page.getByLabel('Choose a 6-digit PIN').fill(pin);
  await page.getByLabel('Repeat the PIN').fill(pin);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Save PIN' }).click();
  await expect(page).not.toHaveURL(/\/register/);
}

/** A tiny valid PNG to stand in for an ID scan. */
export const ID_IMAGE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * A call through the customer BFF with the page's own session (cookie + CSRF header), for set-up
 * steps whose forms are not what the test is about.
 */
export async function bff<T>(page: Page, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const csrf = (await page.context().cookies()).find((c) => c.name === 'ekub_web_csrf')?.value ?? '';
  const res = await page.request.fetch(`${WEB_URL}/bff${path}`, {
    method,
    headers: { 'x-csrf-token': csrf, 'idempotency-key': randomUUID(), accept: 'application/json' },
    data: body,
  });
  expect(res.ok(), `${method} ${path}: ${res.status()} ${await res.text()}`).toBe(true);
  return (await res.json()) as T;
}

/** A date `days` from now (YYYY-MM-DD, Addis Ababa is UTC+3 with no DST). */
export function dateIn(days: number): string {
  return new Date(Date.now() + 3 * 3600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

/** Complete rules for a small private weekly Ekub of verified (L1) members. */
export function rules() {
  return {
    contributionAmount: '500.00',
    frequency: 'WEEKLY',
    maxMembers: 3,
    startDate: dateIn(7),
    deadline: { offsetDays: 2, localTime: '18:00' },
    gracePeriodHours: 24,
    defaultAfterDays: 14,
    payoutOffsetDays: 1,
    payoutAllocationMethod: 'PREDETERMINED_ROTATION',
    contributionCollector: 'RECIPIENT_DIRECT',
    shortfallPolicy: 'BLOCK_UNTIL_SETTLED',
    lateFee: { type: 'NONE' },
    minKycLevel: 'L1_BASIC',
    requiresJoinApproval: false,
    membershipRequirements: { minAge: 18 },
    cancellationPolicy: { notes: 'Cancelled before activation only.' },
    exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' },
    agreement: {
      locale: 'en',
      text: 'Each member pays before every deadline and receives the pool once, in order.',
    },
  };
}

/** Console messages that mean the Content-Security-Policy blocked something the app needs. */
export const cspViolations: string[] = [];

export function watchCsp(page: Page): Page {
  // The screen guides would cover what the test clicks; they have a test of their own.
  void page.addInitScript(() => localStorage.setItem('ekub-guide', JSON.stringify({ off: true })));
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to (execute|load|connect|apply)/i.test(m.text())) {
      cspViolations.push(`${page.url()}: ${m.text().slice(0, 200)}`);
    }
  });
  return page;
}
