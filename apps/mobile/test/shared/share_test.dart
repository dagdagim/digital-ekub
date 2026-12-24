import 'package:digital_ekub/shared/share.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('a shared Ekub link carries a well-formed referral code only', () {
    expect(ekubShareLink('https://ekub.test', 'g1', 'AB12cd'), 'https://ekub.test/discover/g1?ref=AB12cd');
    expect(ekubShareLink('https://ekub.test', 'g1'), 'https://ekub.test/discover/g1');
    expect(ekubShareLink('https://ekub.test', 'g1', 'bad code&x=1'), 'https://ekub.test/discover/g1');
  });

  test('only Telegram share links are opened', () {
    final t = telegramShare('https://ekub.test/discover/g1?ref=A', 'Join "Merkato"');
    expect(t, 'https://t.me/share/url?url=https%3A%2F%2Fekub.test%2Fdiscover%2Fg1%3Fref%3DA&text=Join%20%22Merkato%22');
    expect(isTelegramShare(t), isTrue);
    expect(isTelegramShare('javascript:alert(1)'), isFalse);
    expect(isTelegramShare('https://t.me.evil.test/share/url?'), isFalse);
    expect(isTelegramShare(null), isFalse);
  });
}
