import 'package:digital_ekub/app/acting.dart';
import 'package:digital_ekub/features/profile/helping_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

const _member = '3f0c2a5e-8d1b-4c7a-9e2f-1a2b3c4d5e6f';
const _now = '2026-12-23T10:00:00.000Z';

Map<String, Object?> _person(String id, String name) => {'userId': id, 'name': name, 'phoneMasked': '09•••••12'};

Map<String, Object?> _rel(String id, String status) => {
  'id': id,
  'status': status,
  'relationship': 'PARENT',
  'member': _person(_member, 'Almaz Tesfaye'),
  'proxy': _person('00000000-0000-4000-8000-000000000009', 'Me'),
  'consentedAt': status == 'ACTIVE' ? _now : null,
  'revokedAt': null,
  'createdAt': _now,
};

void main() {
  test('the relative is named on their calls, never on sign-in steps', () {
    const who = ActingFor(userId: _member, name: 'Almaz');
    expect(onBehalfHeaders(who, '/api/v1/ekubs'), {'X-On-Behalf-Of': _member});
    expect(onBehalfHeaders(who, '/api/v1/auth/step-up'), isEmpty);
    expect(onBehalfHeaders(null, '/api/v1/ekubs'), isEmpty);
  });

  testWidgets('asks a relative, who agrees with their code', (tester) async {
    var confirmed = false;
    final api = FakeApi()
      ..on(
        'GET /api/v1/proxies',
        (_) => Reply(200, {
          'helping': [if (confirmed) _rel('r1', 'ACTIVE')],
          'helpedBy': <Object?>[],
        }),
      )
      ..on(
        'POST /api/v1/proxies',
        (_) => const Reply(201, {
          'id': 'r1',
          'status': 'PENDING_CONSENT',
          'challengeId': 'ch-1',
          'expiresAt': _now,
          'resendAvailableAt': _now,
        }),
      )
      ..on('POST /api/v1/proxies/r1/confirm', (_) {
        confirmed = true;
        return Reply(200, _rel('r1', 'ACTIVE'));
      });
    await tester.pumpWidget(screen(const HelpingScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('Nobody yet'), findsOneWidget);

    await tester.tap(find.byKey(const Key('help.add')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('help.phone')), '0911223344');
    await tester.pump();
    await tester.tap(find.byKey(const Key('help.send')));
    await tester.pumpAndSettle();
    final ask = api.calls('POST', '/api/v1/proxies').single;
    expect(ask.body, {'memberPhone': '0911223344', 'relationship': 'PARENT'});
    expect(ask.header('Idempotency-Key'), isNotNull);

    await tester.enterText(find.byKey(const Key('help.code')), '654321');
    await tester.pump();
    await tester.tap(find.byKey(const Key('help.confirm')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/proxies/r1/confirm').single.body, {'challengeId': 'ch-1', 'code': '654321'});
    expect(find.text('Almaz Tesfaye'), findsOneWidget);
  });
}
