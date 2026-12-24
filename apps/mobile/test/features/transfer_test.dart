import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/ekubs/featured_screen.dart';
import 'package:digital_ekub/features/profile/transfer_pay.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

const _g = '11111111-2222-4333-8444-555555555555';
const _cbe = 'aaaaaaaa-1111-4111-8111-111111111111';
const _telebirr = 'bbbbbbbb-2222-4222-8222-222222222222';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

List<Map<String, Object?>> _accounts() => [
  {
    'owner': 'COMPANY',
    'id': _cbe,
    'providerCode': 'BANK:CBE',
    'accountNumber': '1000123456789',
    'accountName': 'Digital Ekub PLC',
  },
  {
    'owner': 'COMPANY',
    'id': _telebirr,
    'providerCode': 'TELEBIRR',
    'accountNumber': '0911000000',
    'accountName': 'Digital Ekub PLC',
  },
];

Map<String, Object?> _payment({String status = 'PENDING', String? reason}) => {
  'id': 'mp-1',
  'purpose': 'SUBSCRIPTION_INVOICE',
  'targetId': 'inv-1',
  'status': status,
  'amount': _money('500.00'),
  'providerCode': 'BANK:CBE',
  'externalReference': 'FT2501ABCD',
  'rejectionReason': reason,
  'paidAt': '2027-01-02T08:00:00.000Z',
  'decidedAt': null,
  'createdAt': '2027-01-02T08:05:00.000Z',
};

Widget _sheet(FakeApi api) => screen(
  Scaffold(
    body: PayByTransferSheet(
      purpose: 'SUBSCRIPTION_INVOICE',
      targetId: 'inv-1',
      amount: MoneyResponse.fromJson(_money('500.00')),
      accounts: [for (final a in _accounts()) ReceivingAccountResponse.fromJson(a)],
    ),
  ),
  api,
);

void main() {
  test('the featured price is worked out exactly', () {
    expect(featuredTotal('50.00', 8), '400.00');
    expect(featuredTotal('0.10', 3), '0.30');
    expect(featuredTotal('49.99', 30), '1499.70');
    expect(featuredTotal('50.00', 0), isNull);
    expect(cleanReference('  FT 2501 ABCD '), 'FT2501ABCD');
  });

  testWidgets('"I sent it" needs the account and a proof, then reports the transfer', (tester) async {
    final api = FakeApi()
      ..on('POST /api/v1/manual-payments', (_) => Reply(201, _payment()))
      ..on('GET /api/v1/manual-payments', (_) => Reply(200, {'data': <Object>[]}));
    await tester.pumpWidget(_sheet(api));
    await tester.pumpAndSettle();
    expect(find.textContaining('Send exactly 500 birr'), findsOneWidget);
    expect(find.text('1000123456789'), findsOneWidget);

    FilledButton send() => tester.widget<FilledButton>(find.byKey(const Key('transfer.send')));
    expect(send().onPressed, isNull);
    await tester.tap(find.byKey(const Key('transfer.account.$_cbe')));
    await tester.enterText(find.byKey(const Key('transfer.reference')), ' FT 2501 ABCD ');
    await tester.pump();
    expect(send().onPressed, isNotNull);

    await tester.ensureVisible(find.byKey(const Key('transfer.send')));
    await tester.tap(find.byKey(const Key('transfer.send')));
    await tester.pumpAndSettle();
    final body = api.calls('POST', '/api/v1/manual-payments').single.body! as Map;
    expect(body['purpose'], 'SUBSCRIPTION_INVOICE');
    expect(body['targetId'], 'inv-1');
    expect(body['companyAccountId'], _cbe);
    expect(body['amount'], '500.00');
    expect(body['externalReference'], 'FT2501ABCD');
    expect(DateTime.parse(body['paidAt']! as String).isUtc, isTrue);
    expect(body.containsKey('evidenceFileId'), isFalse);
    expect(find.textContaining('We check transfers against our statement'), findsOneWidget);
  });

  testWidgets('a reused transaction ID is explained in plain words', (tester) async {
    final api = FakeApi()
      ..on(
        'POST /api/v1/manual-payments',
        (_) => Reply(409, {
          'type': 'about:blank',
          'status': 409,
          'code': 'TRANSACTION_ID_ALREADY_USED',
          'title': 'This transaction ID was already used for a payment',
        }),
      );
    await tester.pumpWidget(_sheet(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('transfer.account.$_telebirr')));
    await tester.enterText(find.byKey(const Key('transfer.reference')), 'CHK12345');
    await tester.pump();
    await tester.ensureVisible(find.byKey(const Key('transfer.send')));
    await tester.tap(find.byKey(const Key('transfer.send')));
    await tester.pumpAndSettle();
    expect(find.text('This transaction ID was already used for another payment.'), findsOneWidget);
  });

  testWidgets('an organizer asks to be featured for some days, then sees where to pay', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/ekubs/$_g', (_) => Reply(200, {...groupJson(status: 'RECRUITING', role: 'ORGANIZER')}))
      ..on(
        'GET /api/v1/ekubs/$_g/featured',
        (_) => Reply(200, {
          'price': {
            'perDay': _money('50.00'),
            'label': '50.00 ETB',
            'disclosure': {'en': '50 birr a day', 'am': 'በቀን 50 ብር'},
            'maxDays': 30,
          },
          'listings': <Object>[],
        }),
      )
      ..on('GET /api/v1/manual-payments', (_) => Reply(200, {'data': <Object>[]}))
      ..on(
        'POST /api/v1/ekubs/$_g/featured',
        (_) => Reply(201, {
          'listing': {
            'id': 'fl-1',
            'groupId': _g,
            'days': 8,
            'amount': _money('400.00'),
            'status': 'AWAITING_PAYMENT',
            'startsAt': null,
            'endsAt': null,
            'payments': <Object>[],
            'createdAt': '2027-01-02T08:00:00.000Z',
          },
          'payTo': _accounts(),
        }),
      );
    await tester.pumpWidget(screen(const FeaturedScreen(groupId: _g), api));
    await tester.pumpAndSettle();
    expect(find.textContaining('50 birr a day'), findsOneWidget);
    await tester.tap(find.byKey(const Key('featured.more')));
    await tester.pump();
    expect(find.text('Total: 400 birr'), findsOneWidget);

    await tester.tap(find.byKey(const Key('featured.continue')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/ekubs/$_g/featured').single.body, {'days': 8});
    expect(find.textContaining('Send exactly 400 birr'), findsOneWidget);
  });

  testWidgets('a transfer being checked is said so, with how it went', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/manual-payments',
        (_) => Reply(200, {
          'data': [_payment(status: 'REJECTED', reason: 'Nothing arrived with this ID')],
        }),
      );
    await tester.pumpWidget(screen(const Scaffold(body: SingleChildScrollView(child: MyTransfers())), api));
    await tester.pumpAndSettle();
    expect(find.text('Not accepted'), findsOneWidget);
    expect(find.textContaining('Nothing arrived with this ID'), findsOneWidget);
  });
}
