import 'package:digital_ekub/features/ekubs/my_goals_screen.dart';
import 'package:digital_ekub/features/profile/telegram_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

Map<String, Object?> _item(String id, String name, {Map<String, Object?>? goal, bool? onTrack, int? toGoal}) => {
  'groupId': id,
  'groupName': name,
  'groupStatus': 'ACTIVE',
  'frequency': 'MONTHLY',
  'contribution': _money('1000.00'),
  'canSetGoal': true,
  'goal': goal,
  'paymentsToGoal': toGoal,
  'paymentsLeftInEkub': 6,
  'onTrack': onTrack,
};

void main() {
  testWidgets('my goals: the total, each goal with what is left, and Ekubs without one', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/users/me/goals',
        (_) => Reply(200, {
          'items': [
            _item(
              'g1',
              'Merkato Traders',
              goal: {
                'name': 'A car',
                'source': 'MINE',
                'target': _money('10000.00'),
                'saved': _money('4000.00'),
                'left': _money('6000.00'),
                'percent': 40,
                'reached': false,
              },
              onTrack: true,
              toGoal: 6,
            ),
            _item('g2', 'Family Ekub'),
          ],
          'total': {
            'goals': 1,
            'reached': 0,
            'target': _money('10000.00'),
            'saved': _money('4000.00'),
            'left': _money('6000.00'),
            'percent': 40,
          },
        }),
      );
    await tester.pumpWidget(screen(const MyGoalsScreen(), api));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('goals.total')), findsOneWidget);
    expect(find.text('A car'), findsOneWidget);
    expect(find.text('On track: 6 more payments in this Ekub'), findsOneWidget);
    expect(find.bySemanticsLabel('40% of the goal saved'), findsWidgets);
    await tester.scrollUntilVisible(find.byKey(const Key('goals.add.g2')), 200);
    expect(find.byKey(const Key('goals.add.g2')), findsOneWidget);
  });

  testWidgets('telegram: linking makes a one-time link; a linked account can unlink', (tester) async {
    var linked = false;
    final api = FakeApi()
      ..on(
        'GET /api/v1/users/me/telegram',
        (_) => Reply(200, {
          'available': true,
          'botUsername': 'DigitalEkubBot',
          'linked': linked,
          'username': linked ? 'hana_t' : null,
          'linkedAt': linked ? '2026-12-24T08:00:00.000Z' : null,
        }),
      )
      ..on(
        'POST /api/v1/users/me/telegram/link',
        (_) => Reply(200, {'url': 'https://t.me/DigitalEkubBot?start=abc', 'expiresAt': '2026-12-24T09:00:00.000Z'}),
      )
      ..on('DELETE /api/v1/users/me/telegram', (_) => const Reply(204));
    await tester.pumpWidget(screen(const TelegramScreen(), api));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('tg.notLinked')), findsOneWidget);
    await tester.tap(find.byKey(const Key('tg.connect')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/users/me/telegram/link'), hasLength(1));
    expect(find.byKey(const Key('tg.pending')), findsOneWidget);

    linked = true;
    await tester.tap(find.byKey(const Key('tg.check')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('tg.linked')), findsOneWidget);
    expect(find.text('@hana_t'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('tg.unlink')));
    await tester.tap(find.byKey(const Key('tg.unlink')));
    await tester.pumpAndSettle();
    linked = false;
    await tester.tap(find.widgetWithText(FilledButton, 'Unlink Telegram').last);
    await tester.pumpAndSettle();
    expect(api.calls('DELETE', '/api/v1/users/me/telegram'), hasLength(1));
    expect(find.byKey(const Key('tg.notLinked')), findsOneWidget);
  });

  testWidgets('telegram: says so when the bot is not switched on', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/users/me/telegram',
        (_) =>
            Reply(200, {'available': false, 'botUsername': null, 'linked': false, 'username': null, 'linkedAt': null}),
      );
    await tester.pumpWidget(screen(const TelegramScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('The Telegram bot is not switched on yet. Check back soon.'), findsOneWidget);
    expect(find.byKey(const Key('tg.connect')), findsNothing);
  });
}
