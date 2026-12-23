import { describe, expect, it } from 'vitest';
import { fanLooksRight, missingFor, PHONE_CALLS, photosFrom } from '@/lib/kyc-check';

const ID = '3f0c2a5e-8d1b-4c7a-9e2f-1a2b3c4d5e6f';
const all = { FRONT: 'f1', ID_BACK: 'f2', SELFIE: 'f3', SELFIE_LEFT: 'f4', SELFIE_RIGHT: 'f5' };

describe('the full ID check', () => {
  it('accepts a 16-digit FAN however it is spaced', () => {
    expect(fanLooksRight('1234 5678 9012 3456')).toBe(true);
    expect(fanLooksRight('1234-5678-9012-3456')).toBe(true);
    expect(fanLooksRight('123456789012345')).toBe(false);
    expect(fanLooksRight('12345678901234AB')).toBe(false);
  });

  it('asks for the back of a card, three faces and the FAN', () => {
    expect(missingFor('L2_VERIFIED', 'FAYDA_NATIONAL_ID', '', { FRONT: 'f1' })).toEqual([
      'the back of the card',
      'the three photos of your face',
      'the number',
    ]);
    expect(missingFor('L2_VERIFIED', 'FAYDA_NATIONAL_ID', '1234567890123456', all)).toEqual([]);
  });

  it('needs no back for a passport, and nothing extra for the basic check', () => {
    const { ID_BACK: _back, ...noBack } = all;
    expect(missingFor('L2_VERIFIED', 'PASSPORT', 'EP1234567', noBack)).toEqual([]);
    expect(missingFor('L1_BASIC', 'KEBELE_ID', '', { FRONT: 'f1' })).toEqual([]);
    expect(missingFor('L1_BASIC', 'KEBELE_ID', '', {})).toEqual(['the document']);
  });

  it('sorts the photos a phone sent into the form', () => {
    expect(photosFrom({ PASSPORT: 'a', SELFIE: 'b', SELFIE_LEFT: 'c', OTHER: 'x' })).toEqual({
      files: { FRONT: 'a', SELFIE: 'b', SELFIE_LEFT: 'c' },
      front: 'PASSPORT',
    });
  });
});

describe('the phone handoff route', () => {
  it('forwards only the calls the phone makes', () => {
    for (const ok of ['connect', `${ID}/upload-intents`, `${ID}/photos`, `${ID}/complete`]) {
      expect(PHONE_CALLS.test(ok)).toBe(true);
    }
    for (const bad of [
      '',
      ID,
      `${ID}/cancel`,
      `${ID}/photos/x`,
      `../users/me`,
      `${ID}/../../admin`,
      'connect/',
    ]) {
      expect(PHONE_CALLS.test(bad)).toBe(false);
    }
  });
});
