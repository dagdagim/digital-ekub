import 'package:digital_ekub/core/phone.dart';
import 'package:digital_ekub/features/contributions/contribution_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('normalises Ethiopian mobile numbers to E.164', () {
    for (final input in ['0911234567', '0911 234 567', '911234567', '251911234567', '+251 91-123-4567']) {
      expect(normalisePhone(input), '+251911234567', reason: input);
    }
    expect(normalisePhone('0712345678'), '+251712345678');
  });

  test('rejects numbers that are not Ethiopian mobiles', () {
    for (final input in ['', '0111234567', '09112345', '+1 202 555 0100', '09112345678', 'abc']) {
      expect(normalisePhone(input), isNull, reason: input);
    }
  });

  test('a PIN is exactly six digits', () {
    expect(isPin('135790'), isTrue);
    expect(isPin('13579'), isFalse);
    expect(isPin('13579a'), isFalse);
  });

  test('paidAtFor is stable for repeated saves and never in the future', () {
    final now = DateTime(2026, 12, 18, 14, 37, 12);
    expect(paidAtFor(DateTime(2026, 12, 18), now), DateTime(2026, 12, 18, 14));
    expect(paidAtFor(DateTime(2026, 12, 18), now.add(const Duration(minutes: 5))), DateTime(2026, 12, 18, 14));
    expect(paidAtFor(DateTime(2026, 12, 10), now), DateTime(2026, 12, 10, 12));
  });
}
