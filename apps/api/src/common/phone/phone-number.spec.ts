import { AppError } from '../errors/app-error';
import { PhoneNumber } from './phone-number';

describe('PhoneNumber', () => {
  it.each([
    ['0911234567', '+251911234567'],
    ['911234567', '+251911234567'],
    ['+251911234567', '+251911234567'],
    ['251911234567', '+251911234567'],
    ['+251 91 123 4567', '+251911234567'],
    ['091-123-4567', '+251911234567'],
    ['0711234567', '+251711234567'],
  ])('normalises %s', (input, e164) => {
    expect(PhoneNumber.parse(input).e164).toBe(e164);
  });

  it.each([
    '0111234567', // Addis Ababa landline
    '091123456', // too short
    '09112345678', // too long
    '+254711234567', // Kenya
    '+1 202 555 0100',
    'abc',
    '',
    '0811234567', // prefix not allowed
  ])('rejects %p', (input) => {
    expect(() => PhoneNumber.parse(input)).toThrow(AppError);
  });

  it('respects the configured prefix allow-list', () => {
    expect(() => PhoneNumber.parse('0711234567', ['9'])).toThrow(AppError);
  });

  it('masks for display', () => {
    expect(PhoneNumber.parse('0911234567').masked).toBe('+2519****4567');
  });
});
