import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/ekubs/goal_panel.dart';
import 'package:digital_ekub/shared/goal_bar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

Widget _panel(FakeApi api, Map<String, Object?> json) =>
    screen(Scaffold(body: GoalPanel(GroupResponse.fromJson(json))), api);

void main() {
  testWidgets('shows saved and left towards the group goal', (tester) async {
    await tester.pumpWidget(
      _panel(
        FakeApi(),
        groupJson(
          actions: const ['SET_MY_GOAL'],
          goal: {'name': 'School fees', 'amount': _money('12000.00'), 'payoutCoversGoal': false},
          myGoalProgress: {
            'name': 'School fees',
            'source': 'GROUP',
            'target': _money('12000.00'),
            'saved': _money('3000.00'),
            'left': _money('9000.00'),
            'percent': 25,
            'reached': false,
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Saving for: School fees'), findsOneWidget);
    expect(tester.widget<GoalBar>(find.byKey(const Key('goal.bar'))).percent, 25);
    expect(find.text('25%'), findsOneWidget);
    expect(find.text('3,000 birr'), findsOneWidget);
    expect(find.text('9,000 birr'), findsOneWidget);
    expect(find.text('The goal the organizer set for everyone.'), findsOneWidget);
    expect(find.textContaining('One pot is less than the target'), findsOneWidget);
    expect(find.text('Set my own goal'), findsOneWidget);
  });

  testWidgets('a member sets their own goal', (tester) async {
    final api = FakeApi()
      ..on(
        'PUT /api/v1/ekubs/11111111-2222-4333-8444-555555555555/members/me/goal',
        (_) => Reply(200, {
          'name': 'A fridge',
          'source': 'MINE',
          'target': _money('20000.00'),
          'saved': _money('0.00'),
          'left': _money('20000.00'),
          'percent': 0,
          'reached': false,
        }),
      );
    await tester.pumpWidget(_panel(api, groupJson(actions: const ['SET_MY_GOAL'])));
    await tester.pumpAndSettle();
    expect(find.text('Saving for something?'), findsOneWidget);

    await tester.tap(find.byKey(const Key('goal.set')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('goal.name')), 'A fridge');
    await tester.enterText(find.byKey(const Key('goal.amount')), '20,000');
    await tester.pump();
    await tester.tap(find.byKey(const Key('goal.save')));
    await tester.pumpAndSettle();
    expect(api.calls('PUT', '/api/v1/ekubs/11111111-2222-4333-8444-555555555555/members/me/goal').single.body, {
      'name': 'A fridge',
      'amount': '20000.00',
    });
  });

  testWidgets('says nothing to someone who is not a member', (tester) async {
    await tester.pumpWidget(_panel(FakeApi(), {...groupJson(), 'access': 'PREVIEW'}));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('goal.panel')), findsNothing);
  });
}
