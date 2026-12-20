import { describe, expect, it } from 'vitest';
import { nextPath } from '../src/client/next-path';

const ORIGIN = 'https://app.example';
const go = (next: string) => nextPath(`?next=${encodeURIComponent(next)}`, ORIGIN);

describe('where sign-in leads', () => {
  it('returns to a page of this site', () => {
    expect(go('/ekubs/1')).toBe('/ekubs/1');
    expect(go('/kyc?status=SUBMITTED#top')).toBe('/kyc?status=SUBMITTED#top');
    expect(nextPath('', ORIGIN)).toBe('/');
  });

  it('never leaves the site, however the link is written', () => {
    for (const next of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/\r\\evil.example',
      '\t//evil.example',
      '/.//evil.example',
      '/a/..//evil.example',
      'javascript:alert(1)',
      ' javascript:alert(1)',
      'evil.example',
    ]) {
      const to = go(next);
      expect(new URL(to, ORIGIN).origin, JSON.stringify(next)).toBe(ORIGIN);
      expect(to, JSON.stringify(next)).toBe('/');
    }
  });
});
