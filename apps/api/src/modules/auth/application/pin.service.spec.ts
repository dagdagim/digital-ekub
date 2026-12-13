import { AppError } from '../../../common/errors/app-error';
import { assertStrongPin } from './pin.service';

describe('assertStrongPin', () => {
  it.each(['000000', '111111', '123456', '654321', '890123', '121212', '123123', '112233'])(
    'rejects weak %s',
    (pin) => {
      expect(() => assertStrongPin(pin)).toThrow(expect.objectContaining({ code: 'WEAK_PIN' }));
    },
  );

  it.each(['12345', '1234567', 'abcdef', '12 456'])('rejects malformed %p', (pin) => {
    expect(() => assertStrongPin(pin)).toThrow(AppError);
  });

  it('rejects date-of-birth patterns when DOB is known', () => {
    expect(() => assertStrongPin('150390', new Date(Date.UTC(1990, 2, 15)))).toThrow(
      expect.objectContaining({ code: 'WEAK_PIN' }),
    );
  });

  it.each(['482915', '730264', '918273'])('accepts %s', (pin) => {
    expect(() => assertStrongPin(pin)).not.toThrow();
  });
});
