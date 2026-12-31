import { maskIdNumber } from './signatures.service';

describe('maskIdNumber', () => {
  it('keeps only the last four characters', () => {
    expect(maskIdNumber('ET1234567')).toBe('•••••4567');
    expect(maskIdNumber('AA 123 4567')).toBe('•••••4567');
  });

  it('hides most of a short number and always shows at least three dots', () => {
    expect(maskIdNumber('1234')).toBe('•••4');
    expect(maskIdNumber('12')).toBe('•••2');
  });

  it('gives nothing for an empty number', () => {
    expect(maskIdNumber('   ')).toBeNull();
  });
});
