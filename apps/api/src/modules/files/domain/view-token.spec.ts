import { randomBytes } from 'node:crypto';
import { readViewToken, signViewToken, viewTokenKey } from './view-token';

describe('encrypted file view tokens', () => {
  const key = viewTokenKey(randomBytes(32));
  const claims = { f: 'file-1', s: 'staff-1', e: 1_000, n: 'fayda.jpg' };

  it('reads back what was signed until it expires', () => {
    const token = signViewToken(key, claims);
    expect(readViewToken(key, token, 999)).toEqual(claims);
    expect(readViewToken(key, token, 1_000)).toEqual(claims);
    expect(readViewToken(key, token, 1_001)).toBeNull();
  });

  it('refuses a changed body, a changed signature, another key and junk', () => {
    const token = signViewToken(key, claims);
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ ...claims, s: 'staff-2' })).toString('base64url')}.${sig}`;
    expect(readViewToken(key, forged, 0)).toBeNull();
    const flipped = token.endsWith('A') ? 'B' : 'A';
    expect(readViewToken(key, `${token.slice(0, -1)}${flipped}`, 0)).toBeNull();
    expect(readViewToken(viewTokenKey(randomBytes(32)), token, 0)).toBeNull();
    for (const junk of ['', '.', 'abc', 'abc.def', `${'a'.repeat(3000)}.x`]) {
      expect(readViewToken(key, junk, 0)).toBeNull();
    }
  });

  it('derives a key different from the field key', () => {
    const field = randomBytes(32);
    expect(viewTokenKey(field).equals(field)).toBe(false);
  });
});
