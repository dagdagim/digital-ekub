import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/ekubs/pot_live.dart';
import 'package:digital_ekub/features/home/home_screen.dart';
import 'package:digital_ekub/shared/speech.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

PendingAttestationResponse _pending({String? reference = 'cl45xyz123', bool evidence = false}) =>
    PendingAttestationResponse.fromJson({
      'id': 'c1',
      'obligationId': 'o1',
      'group': {'id': 'g1', 'name': 'Merkato traders Ekub'},
      'roundNumber': 2,
      'payer': 'Dawit Alemu',
      'amount': {'amount': '5000.00', 'currency': 'ETB'},
      'method': null,
      'providerCode': 'TELEBIRR',
      'externalReference': reference,
      'hasEvidence': evidence,
      'sentTo': {'providerCode': 'TELEBIRR', 'accountMasked': '•••• 3344', 'accountName': 'Abebe Kebede'},
      'riskFlags': <Object?>[],
      'paidAt': '2027-01-12T09:00:00.000Z',
      'recordedAt': '2027-01-12T09:05:00.000Z',
      'attestAs': 'ORGANIZER',
    });

Widget _card(PendingAttestationResponse r) => Scaffold(body: ListView(children: [ConfirmCard(r)]));

void main() {
  testWidgets('"Did this money reach you?" shows the transaction ID in capitals, the amount and your account', (
    tester,
  ) async {
    final api = FakeApi()..on('POST /api/v1/contribution-records/c1/attest', (_) => const Reply(200, {}));
    tester.view
      ..physicalSize = const Size(420 * 3, 1600 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(_card(_pending()), api));
    await tester.pumpAndSettle();

    expect(find.text('Dawit Alemu says they paid you'), findsOneWidget);
    expect(find.text('CL45XYZ123'), findsOneWidget);
    expect(find.text('•••• 3344'), findsOneWidget);
    expect(find.textContaining('Abebe Kebede'), findsOneWidget);
    expect(find.byKey(const Key('confirm.shot')), findsNothing);

    await tester.tap(find.byKey(const Key('confirm.yes.c1')));
    await tester.pumpAndSettle();
    final body = api.calls('POST', '/api/v1/contribution-records/c1/attest').single.body as Map;
    expect(body['decision'], 'CONFIRM');
  });

  testWidgets('"No" asks what is wrong and sends it with the answer', (tester) async {
    final api = FakeApi()..on('POST /api/v1/contribution-records/c1/attest', (_) => const Reply(200, {}));
    tester.view
      ..physicalSize = const Size(420 * 3, 1600 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(screen(_card(_pending(reference: null)), api));
    await tester.pumpAndSettle();
    expect(find.text('None given'), findsOneWidget);

    await tester.tap(find.byKey(const Key('confirm.no.c1')));
    await tester.pumpAndSettle();
    expect(find.text('What is wrong? Dawit Alemu will see this.'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'No money arrived');
    await tester.pumpAndSettle();
    await tester.tap(find.text('No, I did not receive it'));
    await tester.pumpAndSettle();
    final body = api.calls('POST', '/api/v1/contribution-records/c1/attest').single.body as Map;
    expect(body['decision'], 'DENY');
    expect(body['reason'], 'No money arrived');
  });

  testWidgets('the pot ring counts who has paid and says the pot goes out once everyone has', (tester) async {
    RoundResponse round(String status, String collected, int paid, {int k = 1, int? now}) => RoundResponse.fromJson({
      'id': 'r2',
      'roundNumber': 2,
      'status': status,
      'startsAt': '2027-01-11T06:00:00.000Z',
      'contributionDeadline': '2027-01-15T15:00:00.000Z',
      'graceEndsAt': '2027-01-16T03:00:00.000Z',
      'scheduledPayoutAt': '2027-01-17T06:00:00.000Z',
      'recipient': {'membershipId': 'm2', 'displayName': 'Sara Tesfaye'},
      'expectedPool': {'amount': '20000.00', 'currency': 'ETB'},
      'collected': {'amount': collected, 'currency': 'ETB'},
      'settledCount': paid,
      'outstandingCount': 4 - paid,
      'states': {'paid': paid, 'checking': 0, 'late': 0, 'due': 4 - paid},
      'paymentsPerRound': k,
      'currentPayment': now,
    });
    final api = FakeApi();
    final said = <String>[];
    await tester.pumpWidget(
      screen(
        Scaffold(
          body: PotLiveCard(round: round('COLLECTING', '10000.00', 2), people: const []),
        ),
        api,
        extra: [speakerProvider.overrideWithValue(_Said(said))],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('2/4'), findsOneWidget);
    expect(find.text('Round 2 pot'), findsOneWidget);
    expect(find.text('Sara Tesfaye receives this round.'), findsOneWidget);

    // Everyone in: the pot-full moment, worded by the cycle, said aloud once.
    await tester.pumpWidget(
      screen(
        Scaffold(
          body: PotLiveCard(round: round('COLLECTION_COMPLETE', '20000.00', 4), people: const [], frequency: 'WEEKLY'),
        ),
        api,
        extra: [speakerProvider.overrideWithValue(_Said(said))],
      ),
    );
    await tester.pumpAndSettle(const Duration(milliseconds: 100));
    await tester.pump(const Duration(seconds: 2));
    expect(find.byKey(const Key('ekub.potFull.title')), findsOneWidget);
    expect(find.text('This week’s pot is full'), findsOneWidget);
    expect(find.text('Everyone has paid. The pot goes to Sara Tesfaye now.'), findsOneWidget);
    expect(said, ['This week’s pot is full']);

    // Weekly payments, the pot every 4 weeks: the card says which week, the moment says "month".
    await tester.pumpWidget(
      screen(
        Scaffold(
          body: PotLiveCard(
            round: round('COLLECTING', '10000.00', 2, k: 4, now: 2),
            people: const [],
            frequency: 'WEEKLY',
          ),
        ),
        api,
        extra: [speakerProvider.overrideWithValue(_Said(said))],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Week 2 of 4'), findsOneWidget);
    expect(find.byKey(const Key('ekub.potSteps')), findsOneWidget);
    await tester.pumpWidget(
      screen(
        Scaffold(
          body: PotLiveCard(
            round: round('COLLECTION_COMPLETE', '80000.00', 4, k: 4, now: 4),
            people: const [],
            frequency: 'WEEKLY',
          ),
        ),
        api,
        extra: [speakerProvider.overrideWithValue(_Said(said))],
      ),
    );
    await tester.pumpAndSettle(const Duration(milliseconds: 100));
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('This month’s pot is full'), findsOneWidget);
  });
}

class _Said implements Speaker {
  _Said(this.lines);

  final List<String> lines;

  @override
  Future<void> say(String text, {required String english, required String languageCode}) async => lines.add(text);
}
