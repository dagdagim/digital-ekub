import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/ekubs/turns.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

const _g = '11111111-2222-4333-8444-555555555555';

Map<String, Object?> _trust({bool trusted = false, String level = 'GOOD'}) => {
  'score': trusted ? 96 : 70,
  'stars': trusted ? 5 : 3.5,
  'level': trusted ? 'EXCELLENT' : level,
  'onTime': trusted ? 24 : 7,
  'late': trusted ? 0 : 2,
  'missed': 0,
  'trustedPayer': trusted,
};

Map<String, Object?> _member(String id, String name, int position, {String role = 'MEMBER'}) => {
  'membershipId': id,
  'displayName': name,
  'role': role,
  'status': 'ACTIVE',
  'position': position,
  'joinedAt': '2026-11-01T08:00:00.000Z',
  'standing': 'GOOD',
  'trust': _trust(),
  'phoneMasked': null,
};

Map<String, Object?> _swap({required String status, String? youAre, String approver = 'ORGANIZER'}) => {
  'id': 'sw-1',
  'groupId': _g,
  'status': status,
  'requester': {'membershipId': 'm-1', 'displayName': 'Hana T.', 'position': 3},
  'counterpart': {'membershipId': 'm-2', 'displayName': 'Dawit M.', 'position': 1},
  'note': 'School fees are due',
  'decisionNote': null,
  'decidedBy': null,
  'approver': approver,
  'youAre': youAre,
  'expiresAt': '2027-01-10T08:00:00.000Z',
  'createdAt': '2027-01-03T08:00:00.000Z',
  'decidedAt': null,
};

FakeApi _swapApi(List<Map<String, Object?>> swaps) => FakeApi()
  ..on('GET /api/v1/ekubs/$_g/swaps', (_) => Reply(200, swaps))
  ..on(
    'GET /api/v1/ekubs/$_g/members',
    (_) => Reply(200, [
      _member('m-2', 'Dawit M.', 1),
      _member('m-4', 'Selam A.', 2),
      _member('m-1', 'Hana T.', 3),
      _member('m-0', 'Abebe K.', 4, role: 'ORGANIZER'),
    ]),
  );

Widget _host(FakeApi api, Widget child) => screen(Scaffold(body: SingleChildScrollView(child: child)), api);

void main() {
  final l = lookupAppLocalizations(const Locale('en'));

  test('a round in plain words, leaving out empty parts', () {
    expect(
      stateLine(l, RoundStateCounts(paid: 3, checking: 1, late: 1, due: 2)),
      '3 paid · 1 being checked · 1 late · 2 to pay',
    );
    expect(stateLine(l, RoundStateCounts(paid: 5, checking: 0, late: 0, due: 0)), '5 paid');
    expect(obligationStateText(l, 'CHECKING'), 'Being checked');
    expect(obligationStateText(l, 'PAID'), isNull);
  });

  testWidgets('a trusted payer gets the badge, others how they usually pay', (tester) async {
    await tester.pumpWidget(
      _host(
        FakeApi(),
        Column(
          children: [
            TrustChip(TrustResponse.fromJson(_trust(trusted: true))),
            TrustChip(TrustResponse.fromJson(_trust(level: 'LOW'))),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Trusted payer'), findsOneWidget);
    expect(find.text('5'), findsOneWidget);
    expect(find.text('3.5'), findsOneWidget);
    expect(find.byKey(const Key('trust.trusted')), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('3.5 out of 5 stars')), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('24 on time, 0 late, 0 missed')), findsOneWidget);
  });

  testWidgets('the organizer holds the draw once everyone is in', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/ekubs/$_g/draws/live',
        (_) => Reply(200, {'serverTime': '2027-01-02T08:00:00.000Z', 'live': null}),
      )
      ..on(
        'GET /api/v1/ekubs/$_g/draws',
        (_) => Reply(200, {
          'method': 'RANDOM_DRAW',
          'howToCheck': 'Hash the seed with each ticket.',
          'canDraw': true,
          'waitingFor': <String>[],
          'draws': <Object>[],
        }),
      )
      ..on(
        'POST /api/v1/ekubs/$_g/draws',
        (_) => Reply(201, {
          'id': 'd-1',
          'drawnAt': '2027-01-02T08:00:00.000Z',
          'seed': 'f' * 64,
          'positions': [1, 2],
          'participants': <Object>[],
          'result': <Object>[],
        }),
      );
    final g = GroupResponse.fromJson(
      groupJson(status: 'READY', role: 'ORGANIZER', rules: {'payoutAllocationMethod': 'RANDOM_DRAW'}),
    );
    await tester.pumpWidget(_host(api, DrawPanel(g)));
    await tester.pumpAndSettle();
    expect(find.text('The draw'), findsOneWidget);
    await tester.tap(find.byKey(const Key('draw.hold')));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Hold the draw').last);
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/ekubs/$_g/draws'), hasLength(1));
    expect(api.calls('POST', '/api/v1/ekubs/$_g/draws').single.header('Idempotency-Key'), isNotEmpty);
  });

  testWidgets('a held draw shows every turn and the seed to check it', (tester) async {
    final api = FakeApi()
      ..on(
        'GET /api/v1/ekubs/$_g/draws/live',
        (_) => Reply(200, {'serverTime': '2027-01-02T08:00:00.000Z', 'live': null}),
      )
      ..on(
        'GET /api/v1/ekubs/$_g/draws',
        (_) => Reply(200, {
          'method': 'RANDOM_DRAW',
          'howToCheck': 'Hash the seed with each ticket.',
          'canDraw': false,
          'waitingFor': ['ALREADY_DRAWN'],
          'draws': [
            {
              'id': 'd-1',
              'drawnAt': '2027-01-02T08:00:00.000Z',
              'seed': 'ab' * 32,
              'positions': [1, 2],
              'participants': [
                {'membershipId': 'm-1', 'displayName': 'Hana T.'},
                {'membershipId': 'm-2', 'displayName': 'Dawit M.'},
              ],
              'result': [
                {'membershipId': 'm-1', 'displayName': 'Hana T.', 'position': 2, 'ticket': '1' * 64},
                {'membershipId': 'm-2', 'displayName': 'Dawit M.', 'position': 1, 'ticket': '2' * 64},
              ],
            },
          ],
        }),
      );
    final g = GroupResponse.fromJson(groupJson(rules: {'payoutAllocationMethod': 'RANDOM_DRAW'}));
    await tester.pumpWidget(_host(api, DrawPanel(g)));
    await tester.pumpAndSettle();
    final dawit = tester.getTopLeft(find.text('Dawit M.')).dy;
    final hana = tester.getTopLeft(find.text('Hana T.')).dy;
    expect(dawit, lessThan(hana));
    expect(find.byKey(const Key('draw.hold')), findsNothing);
    await tester.tap(find.text('Check it yourself'));
    await tester.pumpAndSettle();
    expect(find.text('ab' * 32), findsOneWidget);
    expect(find.text('Hash the seed with each ticket.'), findsOneWidget);
  });

  testWidgets('a member asks for an earlier turn', (tester) async {
    final api = _swapApi([])
      ..on('POST /api/v1/ekubs/$_g/swaps', (_) => Reply(201, _swap(status: 'AWAITING_MEMBER', youAre: 'REQUESTER')));
    await tester.pumpWidget(_host(api, SwapsPanel(GroupResponse.fromJson(groupJson()))));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('swaps.ask')));
    await tester.pumpAndSettle();
    // Only members with an earlier turn than mine (3) are offered; the nearest is not chosen for me.
    expect(find.text('Turn 1: Dawit M.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('swap.note')), 'School fees are due');
    await tester.tap(find.byKey(const Key('swap.send')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/ekubs/$_g/swaps').single.body, {
      'counterpartMembershipId': 'm-2',
      'note': 'School fees are due',
    });
  });

  testWidgets('the asked member agrees', (tester) async {
    final api = _swapApi([_swap(status: 'AWAITING_MEMBER', youAre: 'COUNTERPART')])
      ..on('POST /api/v1/swaps/sw-1/respond', (_) => Reply(200, _swap(status: 'AWAITING_APPROVAL')));
    await tester.pumpWidget(_host(api, SwapsPanel(GroupResponse.fromJson(groupJson()))));
    await tester.pumpAndSettle();
    expect(find.text('Hana T. (turn 3) asks Dawit M. (turn 1)'), findsOneWidget);
    expect(find.textContaining('Waiting for an answer'), findsOneWidget);
    await tester.tap(find.byKey(const Key('swap.agree.sw-1')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/swaps/sw-1/respond').single.body, {'accept': true});
  });

  testWidgets('the organizer turns a swap down with a reason', (tester) async {
    final api = _swapApi([_swap(status: 'AWAITING_APPROVAL')])
      ..on('POST /api/v1/swaps/sw-1/decision', (_) => Reply(200, _swap(status: 'REJECTED')));
    await tester.pumpWidget(_host(api, SwapsPanel(GroupResponse.fromJson(groupJson(role: 'ORGANIZER')))));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('swap.approve.sw-1')), findsOneWidget);
    await tester.tap(find.byKey(const Key('swap.reject.sw-1')));
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(find.byKey(const Key('swap.rejectSend'))).onPressed, isNull);
    await tester.enterText(find.byKey(const Key('swap.rejectNote')), 'Payout already planned');
    await tester.pump();
    await tester.tap(find.byKey(const Key('swap.rejectSend')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/swaps/sw-1/decision').single.body, {
      'decision': 'REJECT',
      'note': 'Payout already planned',
    });
  });

  testWidgets('a refusal is explained in plain words', (tester) async {
    final api = _swapApi([])
      ..on(
        'POST /api/v1/ekubs/$_g/swaps',
        (_) => Reply(422, {
          'type': 'about:blank',
          'status': 422,
          'code': 'SWAP_NOT_ALLOWED',
          'title': 'These turns cannot be swapped',
          'reason': 'PAYOUT_STARTED',
        }),
      );
    await tester.pumpWidget(_host(api, SwapsPanel(GroupResponse.fromJson(groupJson()))));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('swaps.ask')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('swap.send')));
    await tester.pumpAndSettle();
    expect(find.text('One of these pots is already being paid out.'), findsOneWidget);
  });
}
