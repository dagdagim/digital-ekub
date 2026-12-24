import 'package:digital_ekub/features/profile/referrals_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

void main() {
  testWidgets('shows the link as a QR, the people brought and the credit', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/users/me/referrals',
        (_) => Reply(200, {
          'code': 'AB12cd',
          'programme': {'enabled': true, 'qualifiedPerReward': 3, 'rewardAmount': _money('100.00')},
          'joined': 4,
          'qualified': 2,
          'toNextReward': 1,
          'available': _money('100.00'),
          'credits': [
            {
              'id': 'c1',
              'amount': _money('100.00'),
              'remaining': _money('100.00'),
              'reason': 'REFERRAL',
              'createdAt': '2026-12-20T10:00:00.000Z',
            },
          ],
        }),
      );
    await tester.pumpWidget(screen(const ReferralsScreen(), api));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('share.qr')), findsOneWidget);
    expect(find.byKey(const Key('share.telegram')), findsOneWidget);
    expect(find.text('Your code: AB12cd'), findsOneWidget);
    expect(find.text('4'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('1 more until the next one.'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(
      find.text('For every 3 people whose Ekub starts, you get 100 birr off your organizer plan.'),
      findsOneWidget,
    );
  });
}
