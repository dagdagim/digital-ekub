import { describe, expect, it } from 'vitest';
import { ekubShareLink, isTelegramShare, refFrom, telegramShare } from '@/lib/share';

describe('sharing an Ekub', () => {
  it('carries the referral code in the link', () => {
    expect(ekubShareLink('https://ekub.test', 'g1', 'AB12cd')).toBe(
      'https://ekub.test/discover/g1?ref=AB12cd',
    );
    expect(ekubShareLink('https://ekub.test', 'g1')).toBe('https://ekub.test/discover/g1');
    expect(ekubShareLink('https://ekub.test', 'g1', 'bad code&x=1')).toBe('https://ekub.test/discover/g1');
  });

  it('keeps only a well-formed ?ref=', () => {
    expect(refFrom('AB12cd')).toBe('AB12cd');
    expect(refFrom('<script>')).toBeUndefined();
    expect(refFrom('x'.repeat(61))).toBeUndefined();
    expect(refFrom(null)).toBeUndefined();
  });

  it('opens only Telegram share links', () => {
    const t = telegramShare('https://ekub.test/discover/g1?ref=A', 'Join "Merkato"');
    expect(t).toBe(
      'https://t.me/share/url?url=https%3A%2F%2Fekub.test%2Fdiscover%2Fg1%3Fref%3DA&text=Join%20%22Merkato%22',
    );
    expect(isTelegramShare(t)).toBe(true);
    expect(isTelegramShare('javascript:alert(1)')).toBe(false);
    expect(isTelegramShare('https://t.me.evil.test/share/url?')).toBe(false);
  });
});
