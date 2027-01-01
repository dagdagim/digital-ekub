import 'package:digital_ekub/features/contributions/contribution_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Map<String, Object?> _m(String a) => {'amount': a, 'currency': 'ETB'};

Map<String, Object?> _ob({
  String status = 'DUE',
  String collector = 'COMPANY',
  List<Object?> accounts = const [],
  List<String> actions = const ['RECORD_OFF_PLATFORM_PAYMENT'],
  Map<String, Object?>? checker,
  bool ownShare = false,
}) => {
  'id': 'o1',
  'group': {'id': 'g1', 'name': 'Merkato traders Ekub'},
  'roundNumber': 2,
  'installmentNumber': 1,
  'paymentsPerRound': 1,
  'frequency': 'WEEKLY',
  'status': status,
  'amountDue': _m('5000.00'),
  'lateFeeDue': _m('0.00'),
  'totalDue': _m('5000.00'),
  'opensAt': '2027-01-11T06:00:00.000Z',
  'dueAt': '2027-01-15T15:00:00.000Z',
  'graceEndsAt': '2027-01-16T03:00:00.000Z',
  'isLate': false,
  'settledAt': null,
  'operatingMode': 'TRACKING',
  'collector': collector,
  'receivingAccounts': accounts,
  'checker': checker ?? {'role': collector == 'COMPANY' ? 'PLATFORM' : 'ORGANIZER', 'displayName': null},
  'ownShare': ownShare,
  'settlement': null,
  'payment': null,
  'paymentOptions': <Object?>[],
  'allowedActions': actions,
};

const _accounts = [
  {
    'owner': 'COMPANY',
    'id': 'a1',
    'providerCode': 'BANK:CBE',
    'accountNumber': '1000123456789',
    'accountName': 'Digital Ekub PLC',
  },
  {
    'owner': 'COMPANY',
    'id': 'a2',
    'providerCode': 'TELEBIRR',
    'accountNumber': '0911223344',
    'accountName': 'Digital Ekub PLC',
  },
];

const _record = {
  'id': 'c1',
  'obligationId': 'o1',
  'status': 'PENDING_ATTESTATION',
  'evidenceClass': 'MUTUAL_ATTESTATION',
  'amount': {'amount': '5000.00', 'currency': 'ETB'},
  'method': 'MOBILE_MONEY_P2P',
  'providerCode': 'TELEBIRR',
  'externalReference': 'CL45XYZ123',
  'hasEvidence': false,
  'rejectionReason': null,
  'paidAt': '2027-01-12T09:00:00.000Z',
  'confirmedAt': null,
  'awaiting': ['STAFF'],
  'attestations': <Object?>[],
};

void main() {
  testWidgets('a company Ekub round shows where to send the money and records the transfer with its account', (
    tester,
  ) async {
    final api = FakeApi()
      ..on('GET /api/v1/contributions/o1', (_) => Reply(200, _ob(accounts: _accounts)))
      ..on('POST /api/v1/contributions/o1/off-platform', (_) => const Reply(201, _record));
    tester.view
      ..physicalSize = const Size(420 * 3, 1800 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(const ContributionScreen(id: 'o1'), api));
    await tester.pumpAndSettle();

    expect(find.text('To pay'), findsOneWidget);
    expect(find.text('1000123456789'), findsOneWidget);
    expect(find.text('0911223344'), findsOneWidget);
    expect(find.text('Digital Ekub staff checks it'), findsOneWidget);
    // Whose account it is, and who approves the payment.
    expect(find.textContaining('Digital Ekub’s account'), findsNWidgets(2));
    expect(find.text('Digital Ekub staff checks that the money arrived and approves your payment.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('contribution.offPlatform')));
    await tester.pumpAndSettle();
    // A company account cannot take cash, so cash is not offered.
    expect(find.byKey(const Key('sent.cash')), findsNothing);
    final save = find.byKey(const Key('offPlatform.save'));
    expect(tester.widget<FilledButton>(save).onPressed, isNull);

    await tester.tap(find.byKey(const Key('sent.account.a2')));
    await tester.enterText(find.byKey(const Key('sent.reference')), 'CL45 XYZ 123');
    await tester.pumpAndSettle();
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();

    final body = api.calls('POST', '/api/v1/contributions/o1/off-platform').single.body as Map;
    expect(body['providerCode'], 'TELEBIRR');
    expect(body['amount'], '5000.00');
    expect(body['externalReference'], 'CL45XYZ123');
    expect(body.containsKey('method'), isFalse);
    expect(find.textContaining('Thank you. Digital Ekub staff checks it'), findsOneWidget);
  });

  testWidgets('a round that has not started says from when it can be paid, with no button', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/contributions/o1', (_) => Reply(200, _ob(status: 'SCHEDULED', actions: const [])));
    await tester.pumpWidget(screen(const ContributionScreen(id: 'o1'), api));
    await tester.pumpAndSettle();
    expect(find.text('Coming up'), findsOneWidget);
    expect(find.text('You can pay from'), findsOneWidget);
    expect(find.textContaining('Paying opens when round 2 starts'), findsOneWidget);
    expect(find.byKey(const Key('contribution.offPlatform')), findsNothing);
  });

  testWidgets('cash to the organizer needs no transaction ID', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/contributions/o1', (_) => Reply(200, _ob(collector: 'ORGANIZER')))
      ..on('POST /api/v1/contributions/o1/off-platform', (_) => const Reply(201, _record));
    tester.view
      ..physicalSize = const Size(420 * 3, 1800 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(const ContributionScreen(id: 'o1'), api));
    await tester.pumpAndSettle();
    expect(find.text('How to pay'), findsOneWidget);
    await tester.tap(find.byKey(const Key('contribution.offPlatform')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('sent.cash')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('sent.reference')), findsNothing);
    await tester.tap(find.byKey(const Key('offPlatform.save')));
    await tester.pumpAndSettle();
    final body = api.calls('POST', '/api/v1/contributions/o1/off-platform').single.body as Map;
    expect(body['method'], 'CASH');
    expect(body.containsKey('providerCode'), isFalse);
  });

  testWidgets('the organizer’s account says whose it is, and the organizer is named as the one who approves', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/contributions/o1',
        (_) => Reply(
          200,
          _ob(
            collector: 'ORGANIZER',
            accounts: const [
              {
                'owner': 'ORGANIZER',
                'id': 'a3',
                'providerCode': 'TELEBIRR',
                'accountNumber': '0911000111',
                'accountName': 'Abebe Kebede',
              },
            ],
            checker: const {'role': 'ORGANIZER', 'displayName': 'Abebe Kebede'},
          ),
        ),
      );
    tester.view
      ..physicalSize = const Size(420 * 3, 1800 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(const ContributionScreen(id: 'o1'), api));
    await tester.pumpAndSettle();
    expect(find.textContaining('The organizer’s account'), findsOneWidget);
    expect(find.text('0911000111'), findsOneWidget);
    expect(find.byKey(const Key('round.copy.a3')), findsOneWidget);
    expect(
      find.text('Abebe Kebede, the organizer checks that the money arrived and approves your payment.'),
      findsOneWidget,
    );
  });

  testWidgets('the collector’s own share is marked paid in one tap, with nothing to send and nobody to confirm', (
    tester,
  ) async {
    final api = FakeApi()
      ..on('GET /api/v1/contributions/o1', (_) => Reply(200, _ob(collector: 'ORGANIZER', ownShare: true)))
      ..on(
        'POST /api/v1/contributions/o1/off-platform',
        (_) => Reply(201, {..._record, 'status': 'CONFIRMED', 'awaiting': <Object?>[]}),
      );
    tester.view
      ..physicalSize = const Size(420 * 3, 1800 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(const ContributionScreen(id: 'o1'), api));
    await tester.pumpAndSettle();
    expect(find.text('Your own share'), findsOneWidget);
    expect(find.byKey(const Key('contribution.offPlatform')), findsNothing);
    expect(find.text('Send the money'), findsNothing);
    await tester.tap(find.byKey(const Key('round.ownShare.mark')));
    await tester.pumpAndSettle();
    final body = api.calls('POST', '/api/v1/contributions/o1/off-platform').single.body as Map;
    expect(body['method'], 'OTHER');
    expect(body.containsKey('providerCode'), isFalse);
    expect(body.containsKey('externalReference'), isFalse);
  });
}
