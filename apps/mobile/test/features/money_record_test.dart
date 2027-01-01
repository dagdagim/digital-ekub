import 'package:digital_ekub/features/ekubs/money_record.dart';
import 'package:digital_ekub/features/ekubs/payment_sheet_screen.dart';
import 'package:digital_ekub/features/ekubs/sheet_csv.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

Map<String, Object?> _record() => {
  'group': {
    'id': 'g1',
    'name': 'Merkato traders Ekub',
    'operatingMode': 'TRACKING',
    'collector': 'ORGANIZER',
    'frequency': 'WEEKLY',
    'paymentsPerRound': 1,
  },
  'isOrganizer': true,
  'payments': [
    {
      'id': 'c2',
      'roundNumber': 2,
      'installmentNumber': 1,
      'payer': {'membershipId': 'm2', 'displayName': 'Dawit Alemu'},
      'amount': _money('5000.00'),
      'paidAt': '2027-01-12T09:00:00.000Z',
      'recordedAt': '2027-01-12T09:05:00.000Z',
      'method': 'MOBILE_MONEY_P2P',
      'providerCode': 'TELEBIRR',
      'externalReference': 'cl45xyz123',
      'hasEvidence': true,
      'canOpenEvidence': true,
      'sentTo': null,
      'status': 'CONFIRMED',
      'confirmedBy': {'role': 'ORGANIZER', 'displayName': 'Abebe Kebede'},
      'confirmedAt': '2027-01-12T10:00:00.000Z',
      'rejectionReason': null,
    },
    {
      'id': 'c1',
      'roundNumber': 1,
      'installmentNumber': 1,
      'payer': {'membershipId': 'm1', 'displayName': 'Abebe Kebede'},
      'amount': _money('5000.00'),
      'paidAt': '2027-01-05T09:00:00.000Z',
      'recordedAt': '2027-01-05T09:00:00.000Z',
      'method': 'OTHER',
      'providerCode': null,
      'externalReference': null,
      'hasEvidence': false,
      'canOpenEvidence': false,
      'sentTo': null,
      'status': 'CONFIRMED',
      'confirmedBy': {'role': 'OWN_SHARE', 'displayName': null},
      'confirmedAt': '2027-01-05T09:00:00.000Z',
      'rejectionReason': null,
    },
  ],
  'payouts': [
    {
      'id': 'p1',
      'roundNumber': 1,
      'kind': 'HANDOVER',
      'receiver': 'Abebe Kebede',
      'amount': _money('10000.00'),
      'status': 'CONFIRMED',
      'requestedAt': '2027-01-06T09:00:00.000Z',
      'sentAt': '2027-01-06T10:00:00.000Z',
      'providerCode': 'CBE',
      'externalReference': 'ft2701',
      'hasEvidence': false,
      'canOpenEvidence': false,
      'receiverConfirmedAt': '2027-01-06T11:00:00.000Z',
    },
  ],
};

Map<String, Object?> _cell(String m, int r, String state, {String? amount, String? ref, String? by, int i = 1}) => {
  'roundNumber': r,
  'installmentNumber': i,
  'dueAt': '2027-01-${(r * 7 + i).toString().padLeft(2, '0')}T15:00:00.000Z',
  'membershipId': m,
  'obligationId': 'o-$m-$r-$i',
  'state': state,
  'amountDue': _money('5000.00'),
  'amount': amount == null ? null : _money(amount),
  'paidAt': amount == null ? null : '2027-01-12T09:00:00.000Z',
  'externalReference': ref,
  'contributionId': amount == null ? null : 'c-$m-$r',
  'hasEvidence': false,
  'confirmedBy': by == null ? null : {'role': 'ORGANIZER', 'displayName': by},
  'confirmedAt': by == null ? null : '2027-01-12T10:00:00.000Z',
  'rejectionReason': null,
};

Map<String, Object?> _sheet({required String dawitRound2}) => {
  'group': {
    'id': 'g1',
    'name': 'Merkato traders Ekub',
    'collector': 'ORGANIZER',
    'frequency': 'WEEKLY',
    'paymentsPerRound': 1,
  },
  'currentRound': 2,
  'rounds': [
    for (final n in [1, 2, 3])
      {
        'id': 'r$n',
        'roundNumber': n,
        'status': n == 1 ? 'COMPLETED' : (n == 2 ? 'COLLECTING' : 'SCHEDULED'),
        'opensAt': '2027-01-0${n * 2}T06:00:00.000Z',
        'dueAt': '2027-01-0${n * 2 + 1}T15:00:00.000Z',
        'graceEndsAt': '2027-01-0${n * 2 + 2}T15:00:00.000Z',
        'receiver': n == 1 ? 'Abebe Kebede' : (n == 2 ? 'Dawit Alemu' : null),
        'expected': _money('10000.00'),
        'confirmed': _money(n == 1 ? '10000.00' : (n == 2 && dawitRound2 == 'PAID' ? '10000.00' : '5000.00')),
      },
  ],
  'members': [
    {'membershipId': 'm1', 'displayName': 'Abebe Kebede', 'position': 1, 'status': 'ACTIVE'},
    {'membershipId': 'm2', 'displayName': 'Dawit Alemu', 'position': 2, 'status': 'ACTIVE'},
  ],
  'cells': [
    _cell('m1', 1, 'PAID', amount: '5000.00', by: 'Abebe Kebede'),
    _cell('m2', 1, 'PAID', amount: '5000.00', ref: 'ab12', by: 'Abebe Kebede'),
    _cell('m1', 2, 'PAID', amount: '5000.00', by: 'Abebe Kebede'),
    _cell(
      'm2',
      2,
      dawitRound2,
      amount: dawitRound2 == 'DUE' ? null : '5000.00',
      ref: dawitRound2 == 'DUE' ? null : 'cl45xyz123',
      by: dawitRound2 == 'PAID' ? 'Abebe Kebede' : null,
    ),
    _cell('m1', 3, 'UPCOMING'),
    _cell('m2', 3, 'UPCOMING'),
  ],
};

void _tall(WidgetTester tester) {
  tester.view
    ..physicalSize = const Size(420 * 3, 2000 * 3)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  testWidgets('the money record lists everyone\'s payments by round, and pots handed over apart', (tester) async {
    _tall(tester);
    final api = FakeApi()..on('GET /api/v1/ekubs/g1/money-record', (_) => Reply(200, _record()));
    await tester.pumpWidget(
      screen(
        Scaffold(body: ListView(children: const [EveryonesPayments('g1', organizer: true), PotsHandedOver('g1')])),
        api,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Payment table'), findsOneWidget);
    expect(find.text('Everyone\'s payments'), findsOneWidget);
    expect(find.text('Round 2'), findsOneWidget);
    expect(find.textContaining('CL45XYZ123'), findsOneWidget);
    expect(find.textContaining('Confirmed by Abebe Kebede, the organizer'), findsOneWidget);
    expect(find.textContaining('Own share: nobody else needed to confirm'), findsOneWidget);
    expect(find.text('Pots handed over'), findsOneWidget);
    expect(find.text('Received'), findsOneWidget);
    expect(find.textContaining('FT2701'), findsOneWidget);
  });

  testWidgets('a member sees the record without the way into the table', (tester) async {
    _tall(tester);
    final api = FakeApi()..on('GET /api/v1/ekubs/g1/money-record', (_) => Reply(200, _record()));
    await tester.pumpWidget(
      screen(const Scaffold(body: SingleChildScrollView(child: EveryonesPayments('g1', organizer: false))), api),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('money.sheet')), findsNothing);
    expect(find.text('Dawit Alemu'), findsOneWidget);
  });

  testWidgets('the table ticks a box green by itself once the organizer confirms, and filters', (tester) async {
    _tall(tester);
    var dawit = 'CHECKING';
    final api = FakeApi()..on('GET /api/v1/ekubs/g1/payment-sheet', (_) => Reply(200, _sheet(dawitRound2: dawit)));
    await tester.pumpWidget(screen(const PaymentSheetScreen(groupId: 'g1'), api));
    await tester.pumpAndSettle();

    // This week's round on the yellow, with the counts.
    expect(find.text('This week, round 2 of 3'), findsOneWidget);
    expect(find.text('The pot goes to Dawit Alemu'), findsOneWidget);
    final box = find.byKey(const Key('sheet.cell.m2.2'));
    expect(find.bySemanticsLabel('Dawit Alemu, Round 2: Being checked'), findsOneWidget);
    expect(find.descendant(of: box, matching: find.text('CL45XYZ123')), findsOneWidget);

    // The organizer answers Yes elsewhere; the table looks again and the box is paid.
    dawit = 'PAID';
    await tester.pump(const Duration(seconds: 30));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Dawit Alemu, Round 2: Paid'), findsOneWidget);

    // Not paid: only members with an unpaid box stay.
    dawit = 'DUE';
    await tester.pump(const Duration(seconds: 30));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('sheet.filter.unpaid')));
    await tester.tap(find.byKey(const Key('sheet.filter.unpaid')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('sheet.cell.m1.1')), findsNothing);
    expect(find.byKey(const Key('sheet.cell.m2.2')), findsOneWidget);

    // A box opens its details.
    await tester.ensureVisible(find.byKey(const Key('sheet.filter.all')));
    await tester.tap(find.byKey(const Key('sheet.filter.all')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('sheet.cell.m2.1')));
    await tester.pumpAndSettle();
    expect(find.text('Round 1, Paid'), findsOneWidget);
    expect(find.text('AB12'), findsWidgets);
  });

  testWidgets('"Download for Excel" hands over a CSV with a BOM and a column per round', (tester) async {
    _tall(tester);
    String? name;
    String? csv;
    final api = FakeApi()..on('GET /api/v1/ekubs/g1/payment-sheet', (_) => Reply(200, _sheet(dawitRound2: 'PAID')));
    await tester.pumpWidget(
      screen(
        const PaymentSheetScreen(groupId: 'g1'),
        api,
        extra: [
          csvSharerProvider.overrideWithValue((n, c) async {
            name = n;
            csv = c;
          }),
        ],
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('sheet.download')));
    await tester.pumpAndSettle();
    expect(name, 'Merkato-traders-Ekub-payments');
    expect(csv, startsWith('\uFEFFMember,Turn,'));
    expect(csv, contains('Dawit Alemu,2,Paid | 5000.00 ETB'));
    expect(csv, contains('ID CL45XYZ123 | checked by Abebe Kebede'));
    expect(csv, contains('Confirmed,,10000.00 / 10000.00 ETB,10000.00 / 10000.00 ETB,5000.00 / 10000.00 ETB'));
  });

  testWidgets('four payments a round: a box per payment under each round, and a CSV column per payment', (
    tester,
  ) async {
    _tall(tester);
    final four = _sheet(dawitRound2: 'PAID');
    (four['group'] as Map)['paymentsPerRound'] = 4;
    four['rounds'] = (four['rounds'] as List).take(1).toList();
    four['currentRound'] = 1;
    four['cells'] = [
      for (final m in ['m1', 'm2'])
        for (var i = 1; i <= 4; i++)
          i <= 2
              ? _cell(m, 1, 'PAID', amount: '5000.00', by: 'Abebe Kebede', i: i)
              : _cell(m, 1, i == 3 ? 'DUE' : 'UPCOMING', i: i),
    ];
    String? csv;
    final api = FakeApi()..on('GET /api/v1/ekubs/g1/payment-sheet', (_) => Reply(200, four));
    await tester.pumpWidget(
      screen(
        const PaymentSheetScreen(groupId: 'g1'),
        api,
        extra: [csvSharerProvider.overrideWithValue((n, c) async => csv = c)],
      ),
    );
    await tester.pumpAndSettle();
    for (var i = 1; i <= 4; i++) {
      expect(find.byKey(Key('sheet.cell.m2.1.$i')), findsOneWidget);
    }
    // The yellow card follows the open payment: week 3 of 4.
    expect(find.textContaining('Week 3 of 4'), findsWidgets);
    await tester.tap(find.byKey(const Key('sheet.download')));
    await tester.pumpAndSettle();
    expect(csv, contains('Round 1, Week 1 of 4'));
    expect(csv, contains('Round 1, Week 4 of 4'));
    // The round's total sits under its last payment.
    expect(csv, contains('Confirmed,,,,,'));
  });

  test('a CSV cell never runs as a formula in Excel', () {
    expect(csvField('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
    expect(csvField('+251911'), "'+251911");
    expect(csvField('Chaltu, Gemechu'), '"Chaltu, Gemechu"');
  });
}
