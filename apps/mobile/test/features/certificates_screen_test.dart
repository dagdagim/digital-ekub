import 'package:digital_ekub/features/profile/certificates_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

const _now = '2026-12-23T10:00:00.000Z';

Map<String, Object?> _cert(String id, {String? revokedAt}) => {
  'id': id,
  'number': 'DE-7K2M9QXH4R',
  'issuedAt': _now,
  'revokedAt': revokedAt,
  'fingerprint': 'ab' * 32,
  'verifyUrl': 'https://ekub.test/verify/DE-7K2M9QXH4R?t=0123456789abcdef',
  'totals': {'ekubs': 2, 'paid': '24000.00', 'received': '30000.00'},
};

void main() {
  testWidgets('makes a first certificate', (tester) async {
    var made = false;
    final api = FakeApi()
      ..on('GET /api/v1/users/me/savings-certificates', (_) => Reply(200, made ? [_cert('c1')] : <Object?>[]))
      ..on('POST /api/v1/users/me/savings-certificates', (_) {
        made = true;
        return Reply(200, _cert('c1'));
      });
    await tester.pumpWidget(screen(const CertificatesScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('No certificate yet'), findsOneWidget);

    await tester.tap(find.byKey(const Key('cert.issue')));
    await tester.pumpAndSettle();
    final post = api.calls('POST', '/api/v1/users/me/savings-certificates').single;
    expect(post.header('Idempotency-Key'), isNotNull);
    expect(find.text('DE-7K2M9QXH4R'), findsOneWidget);
    expect(find.text('2 Ekubs · paid in 24,000 birr · received 30,000 birr'), findsOneWidget);
    expect(find.text('Make a new one with today\'s record'), findsOneWidget);
  });

  testWidgets('withdraws one after asking', (tester) async {
    final api = FakeApi()
      ..on('GET /api/v1/users/me/savings-certificates', (_) => Reply(200, [_cert('c1')]))
      ..on('POST /api/v1/users/me/savings-certificates/c1/revoke', (_) => Reply(200, _cert('c1', revokedAt: _now)));
    await tester.pumpWidget(screen(const CertificatesScreen(), api));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('cert.revoke.c1')));
    await tester.pumpAndSettle();
    expect(find.text('Withdraw this certificate?'), findsOneWidget);
    await tester.tap(find.byKey(const Key('dialog.confirm')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/users/me/savings-certificates/c1/revoke'), hasLength(1));
  });
}
