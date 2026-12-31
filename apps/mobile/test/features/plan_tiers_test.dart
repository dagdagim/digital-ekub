import 'package:digital_ekub/features/profile/subscription_screen.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

const _now = '2027-01-05T10:00:00.000Z';

Map<String, Object?> _plan(String id, String name, String price, Map<String, Object?> limits) => {
  'id': id,
  'code': name.toUpperCase(),
  'version': 1,
  'name': name,
  'tier': 'PREMIUM',
  'billingInterval': 'MONTHLY',
  'price': {'amount': price, 'currency': 'ETB'},
  'limits': limits,
  'isActive': true,
};

final _basic = _plan('p-basic', 'Basic', '150.00', {
  'maxActiveGroups': 3,
  'maxMembersPerGroup': 20,
  'maxPotPerRound': '2000.00',
});
final _plus = _plan('p-plus', 'Plus', '300.00', {
  'maxActiveGroups': 5,
  'maxMembersPerGroup': 50,
  'maxPotPerRound': '50000.00',
});
final _mini = _plan('p-mini', 'Mini', '100.00', {'maxActiveGroups': 1});

void main() {
  testWidgets('shows how much money each plan allows; a bigger one is an upgrade, a smaller one waits', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/subscriptions/me',
        (_) => Reply(200, {
          'subscription': {
            'id': 's1',
            'status': 'ACTIVE',
            'plan': _basic,
            'currentPeriodStart': _now,
            'currentPeriodEnd': '2027-02-05T10:00:00.000Z',
            'cancelAtPeriodEnd': false,
            'cancelledAt': null,
            'createdAt': _now,
          },
          'entitlements': {
            'tier': 'PREMIUM',
            'maxActiveGroups': 3,
            'maxMembersPerGroup': 20,
            'maxPotPerRound': {'amount': '2000.00', 'currency': 'ETB'},
            'publicGroups': false,
          },
        }),
      )
      ..on('GET /api/v1/subscription-plans', (_) => Reply(200, [_mini, _basic, _plus]))
      ..on('GET /api/v1/invoices', (_) => const Reply(200, <Object?>[]))
      ..on('GET /api/v1/manual-payments', (_) => const Reply(200, {'data': <Object?>[]}));
    await tester.pumpWidget(screen(const SubscriptionScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Each round’s pot can be up to 2,000 birr when members pay you or each winner.'), findsOneWidget);
    expect(find.text('Pot up to 50,000 birr a round'), findsOneWidget);
    expect(find.text('Upgrade to Plus'), findsOneWidget);
    expect(find.text('The unused days of your plan come off the price.'), findsOneWidget);
    expect(find.text('You can move to this plan when yours ends.'), findsOneWidget);
    expect(find.text('Choose Mini'), findsNothing);
  });
}
