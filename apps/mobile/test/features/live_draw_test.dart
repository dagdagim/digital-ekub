import 'dart:convert';

import 'package:api_client/api_client.dart';
import 'package:crypto/crypto.dart';
import 'package:digital_ekub/features/ekubs/live_draw_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

const _g = '11111111-2222-4333-8444-555555555555';
const _seed = '7f3a9c0e5b2d4f6182a3c4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f6071829';
String _sha(String s) => sha256.convert(utf8.encode(s)).toString();

/// A draw made the way the server makes it: tickets sorted, the free turns handed out in order.
Map<String, Object?> _draw({String seed = _seed}) {
  final people = [('m-1', 'Me'), ('m-2', 'Hana T.'), ('m-3', 'Abebe K.')];
  final tickets = [for (final p in people) (id: p.$1, name: p.$2, ticket: _sha('$seed:${p.$1}'))]
    ..sort((a, b) => a.ticket.compareTo(b.ticket));
  return {
    'id': 'd-1',
    'drawnAt': '2027-01-02T08:00:00.000Z',
    'seed': seed,
    'commitment': _sha(_seed),
    'committedAt': '2027-01-01T08:00:00.000Z',
    'positions': [1, 2, 3],
    'participants': [
      for (final p in people) {'membershipId': p.$1, 'displayName': p.$2},
    ],
    'result': [
      for (final (i, t) in tickets.indexed)
        {'membershipId': t.id, 'displayName': t.name, 'position': i + 1, 'ticket': t.ticket},
    ],
  };
}

Map<String, Object?> _live({required String status, required DateTime startsAt, Map<String, Object?>? draw}) => {
  'id': 'l-1',
  'status': status,
  'startsAt': startsAt.toUtc().toIso8601String(),
  'commitment': _sha(_seed),
  'announcedAt': '2027-01-01T08:00:00.000Z',
  'participants': [
    {'membershipId': 'm-1', 'displayName': 'Me'},
    {'membershipId': 'm-2', 'displayName': 'Hana T.'},
    {'membershipId': 'm-3', 'displayName': 'Abebe K.'},
  ],
  'reason': null,
  'revealAt': startsAt.toUtc().toIso8601String(),
  'revealStepMs': 3500,
  'draw': draw,
};

void main() {
  test('the phone checks the seed against the fingerprint, and the order against the seed', () {
    final good = DrawResponse.fromJson(_draw());
    expect(verifyDraw(good, _sha(_seed)), (seedMatches: true, orderMatches: true));

    // A different seed than the one sealed before the draw is caught.
    final swapped = DrawResponse.fromJson(_draw(seed: 'ab' * 32));
    expect(verifyDraw(swapped, _sha(_seed)).seedMatches, isFalse);

    // So is an order that does not follow from the seed.
    final json = _draw();
    final result = (json['result']! as List).cast<Map<String, Object?>>();
    final first = result[0]['position'];
    result[0]['position'] = result[1]['position'];
    result[1]['position'] = first;
    expect(verifyDraw(DrawResponse.fromJson(json), _sha(_seed)).orderMatches, isFalse);
  });

  testWidgets('before the start: a countdown, who is in it and the sealed fingerprint', (tester) async {
    final now = DateTime.now().toUtc();
    final api = FakeApi()
      ..on('GET /api/v1/ekubs/$_g', (_) => Reply(200, groupJson()))
      ..on(
        'GET /api/v1/ekubs/$_g/draws/live',
        (_) => Reply(200, {
          'serverTime': now.toIso8601String(),
          'live': _live(status: 'SCHEDULED', startsAt: now.add(const Duration(minutes: 10))),
        }),
      );
    await tester.pumpWidget(screen(const LiveDrawScreen(groupId: _g), api));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.byKey(const Key('live.countdown')), findsOneWidget);
    expect(find.byKey(const Key('live.commitment')), findsOneWidget);
    expect(find.text('3 members in the draw'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('after the reveal: every turn, and both checks pass on the phone', (tester) async {
    final now = DateTime.now().toUtc();
    final api = FakeApi()
      ..on('GET /api/v1/ekubs/$_g', (_) => Reply(200, groupJson()))
      ..on(
        'GET /api/v1/ekubs/$_g/draws/live',
        (_) => Reply(200, {
          'serverTime': now.toIso8601String(),
          'live': _live(status: 'HELD', startsAt: now.subtract(const Duration(minutes: 5)), draw: _draw()),
        }),
      );
    await tester.pumpWidget(screen(const LiveDrawScreen(groupId: _g), api));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.byKey(const Key('live.check.seed')), findsOneWidget);
    expect(find.byKey(const Key('live.check.order')), findsOneWidget);
    expect(find.text('The seed matches the sealed fingerprint'), findsOneWidget);
    await tester.dragUntilVisible(
      find.byKey(const Key('live.replay')),
      find.byType(ListView).first,
      const Offset(0, -200),
    );
    expect(find.byKey(const Key('live.replay')), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
