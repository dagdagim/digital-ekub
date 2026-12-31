import 'package:digital_ekub/features/profile/subscription_screen.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

const _now = '2027-01-05T10:00:00.000Z';

Map<String, Object?> _plan(String id, String name, String price, Map<String, Object?> limits, String rate) => {
  'id': id,
  'code': name.toUpperCase(),
  'version': 1,
  'name': name,
  'tier': 'PREMIUM',
  'billingInterval': 'MONTHLY',
  'price': {'amount': price, 'currency': 'ETB'},
  'limits': limits,
  'isActive': true,
  'companyCommission': {'label': rate, 'basisPoints': null},
};

final _basic = _plan('p-basic', 'Basic', '150.00', {
  'maxActiveGroups': 3,
  'maxMembersPerGroup': 20,
  'maxPotPerRound': '2000.00',
}, '3%');
final _plus = _plan('p-plus', 'Plus', '300.00', {
  'maxActiveGroups': 5,
  'maxMembersPerGroup': 50,
  'maxPotPerRound': '50000.00',
}, '2%');
final _mini = _plan('p-mini', 'Mini', '100.00', {'maxActiveGroups': 1}, '5%');

Map<String, Object?> _mine(Map<String, Object?> plan, {String status = 'ACTIVE'}) => {
  'subscription': {
    'id': 's1',
    'status': status,
    'plan': plan,
    'currentPeriodStart': _now,
    'currentPeriodEnd': status == 'PENDING' ? _now : '2027-02-05T10:00:00.000Z',
    'cancelAtPeriodEnd': false,
    'cancelledAt': null,
    'createdAt': _now,
  },
  'companyCommission': {'label': '3%', 'basisPoints': 300},
  'entitlements': {
    'tier': 'PREMIUM',
    'maxActiveGroups': 3,
    'maxMembersPerGroup': 20,
    'maxPotPerRound': {'amount': '2000.00', 'currency': 'ETB'},
    'publicGroups': false,
  },
};

Finder _in(String key, String text) => find.descendant(of: find.byKey(Key(key)), matching: find.text(text));

void main() {
  testWidgets('shows how much money each plan allows; a bigger one is an upgrade, a smaller one waits', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/subscriptions/me', (_) => Reply(200, _mine(_basic)))
      ..on('GET /api/v1/subscription-plans', (_) => Reply(200, [_plus, _mini, _basic]))
      ..on('GET /api/v1/invoices', (_) => const Reply(200, <Object?>[]))
      ..on('GET /api/v1/manual-payments', (_) => const Reply(200, {'data': <Object?>[]}));
    await tester.pumpWidget(screen(const SubscriptionScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Each round’s pot can be up to 2,000 birr when members pay you or each winner.'), findsOneWidget);
    expect(find.text('Renews Feb 5, 2027'), findsOneWidget);
    // Cheapest first; the pot on each, then what else it gives.
    double top(String id) => tester.getTopLeft(find.byKey(Key('plan.card.$id'))).dy;
    expect(top('p-mini') < top('p-basic') && top('p-basic') < top('p-plus'), isTrue);
    expect(_in('plan.pot.p-plus', 'Up to 50,000 birr'), findsOneWidget);
    expect(_in('plan.pot.p-mini', 'Any size'), findsOneWidget);
    expect(_in('plan.commission.p-plus', '2% commission on Ekubs paid through Digital Ekub'), findsOneWidget);
    expect(_in('plan.tag.p-basic', 'Your plan'), findsOneWidget);
    expect(_in('plan.tag.p-plus', 'Next step up'), findsOneWidget);
    expect(find.text('Upgrade to Plus'), findsOneWidget);
    expect(find.text('This is the plan you have now.'), findsOneWidget);
    expect(find.text('3 Ekubs at a time'), findsOneWidget);
    expect(find.text('Up to 50 members each'), findsOneWidget);
    // A plan without an extra leaves it out instead of saying No.
    expect(find.text('No'), findsNothing);
    expect(find.text('Public Ekubs on Discover'), findsNothing);
    expect(find.text('The unused days of your plan come off the price.'), findsOneWidget);
    expect(find.text('You can move to this plan when yours ends.'), findsOneWidget);
    expect(find.text('Choose Mini'), findsNothing);
    expect(find.text('Ekubs paid through Digital Ekub’s account: 3% commission on each pot.'), findsOneWidget);
  });

  testWidgets('a plan waiting for its transfer says so, with no renew date', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/subscriptions/me', (_) => Reply(200, _mine(_plus, status: 'PENDING')))
      ..on('GET /api/v1/subscription-plans', (_) => Reply(200, [_basic, _plus]))
      ..on(
        'GET /api/v1/invoices',
        (_) => const Reply(200, [
          {
            'id': 'inv1',
            'number': 'INV-2027-000001',
            'subscriptionId': 's1',
            'periodStart': _now,
            'periodEnd': _now,
            'subtotal': {'amount': '300.00', 'currency': 'ETB'},
            'taxAmount': {'amount': '0.00', 'currency': 'ETB'},
            'total': {'amount': '300.00', 'currency': 'ETB'},
            'status': 'OPEN',
            'dueAt': _now,
            'paidAt': null,
            'lines': <Object?>[],
            'createdAt': _now,
          },
        ]),
      )
      ..on(
        'GET /api/v1/manual-payments',
        (_) => const Reply(200, {
          'data': [
            {
              'id': 'mp1',
              'purpose': 'SUBSCRIPTION_INVOICE',
              'targetId': 'inv1',
              'providerCode': 'TELEBIRR',
              'amount': {'amount': '300.00', 'currency': 'ETB'},
              'paidAt': _now,
              'externalReference': 'ABC123',
              'status': 'PENDING',
              'rejectionReason': null,
              'createdAt': _now,
            },
          ],
        }),
      );
    await tester.pumpWidget(screen(const SubscriptionScreen(), api));
    await tester.pumpAndSettle();

    expect(
      find.text('We are checking your transfer. Plus starts when it is confirmed, and its time counts from that day.'),
      findsOneWidget,
    );
    expect(find.textContaining('Renews'), findsNothing);
    expect(_in('plan.tag.p-plus', 'Waiting for payment'), findsOneWidget);
    expect(find.text('It starts when it is paid.'), findsOneWidget);
  });

  testWidgets('pays from a saved wallet number without typing it', (tester) async {
    tester.view
      ..physicalSize = const Size(800, 2400)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = FakeApi()
      ..on('GET /api/v1/subscriptions/me', (_) => Reply(200, _mine(_basic)))
      ..on('GET /api/v1/subscription-plans', (_) => Reply(200, [_basic, _plus]))
      ..on('GET /api/v1/invoices', (_) => const Reply(200, <Object?>[]))
      ..on('GET /api/v1/manual-payments', (_) => const Reply(200, {'data': <Object?>[]}))
      ..on(
        'GET /api/v1/users/me/payout-accounts',
        (_) => const Reply(200, [
          {
            'id': 'acc-tb',
            'providerCode': 'TELEBIRR',
            'accountIdentifierMasked': '+2519****4321',
            'accountHolderName': 'Abebe Kebede',
            'nameMatchStatus': 'MATCHED',
            'status': 'ACTIVE',
            'cooldownUntil': null,
            'isDefault': true,
            'createdAt': _now,
          },
        ]),
      )
      ..on('POST /api/v1/subscriptions', (_) => const Reply(503, {'code': 'SERVICE_UNAVAILABLE'}));
    await tester.pumpWidget(screen(const SubscriptionScreen(), api));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Upgrade to Plus'));
    await tester.pumpAndSettle();
    expect(find.text('+2519****4321'), findsOneWidget);
    expect(find.text('Another number'), findsOneWidget);
    await tester.ensureVisible(find.text('Pay with telebirr'));
    await tester.tap(find.text('Pay with telebirr'));
    await tester.pumpAndSettle();

    final sent = api.calls('POST', '/api/v1/subscriptions').single.body! as Map;
    expect(sent['payoutAccountId'], 'acc-tb');
    expect(sent['providerCode'], 'TELEBIRR');
    expect(sent.containsKey('payerAccount'), isFalse);
  });
}
