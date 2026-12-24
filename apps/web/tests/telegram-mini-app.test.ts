import { describe, expect, it } from 'vitest';
import { toHex } from '../src/components/TelegramMiniApp';

describe('Telegram mini app colours', () => {
  it('turns computed colours into the hex Telegram wants', () => {
    expect(toHex('rgb(241, 242, 244)')).toBe('#f1f2f4');
    expect(toHex('rgba(18, 19, 23, 1)')).toBe('#121317');
    expect(toHex('transparent')).toBeNull();
  });
});
