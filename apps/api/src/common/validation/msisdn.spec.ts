import { ethiopianMsisdn, MSISDN } from './msisdn';

describe('ethiopianMsisdn', () => {
  it.each([
    ['0911234567', '+251911234567'],
    ['0911 234 567', '+251911234567'],
    ['911234567', '+251911234567'],
    ['251911234567', '+251911234567'],
    ['+251 911-234-567', '+251911234567'],
  ])('reads %s as %s', (raw, want) => {
    expect(ethiopianMsisdn(raw)).toBe(want);
    expect(MSISDN.test(want)).toBe(true);
  });

  it.each(['0811234567', '091123456', '1000123456789', 'abc', ''])(
    'leaves %s for the validator to refuse',
    (raw) => {
      expect(ethiopianMsisdn(raw)).toBe(raw);
      expect(MSISDN.test(raw)).toBe(false);
    },
  );
});
