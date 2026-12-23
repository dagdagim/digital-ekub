import 'package:digital_ekub/features/profile/verification_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

FakeApi api(String level) => FakeApi()
  ..on(
    'GET /api/v1/users/me/verification',
    (_) => Reply(200, {'currentLevel': level, 'latest': null, 'history': <Object?>[]}),
  );

/// The page's own list, not the text fields inside it.
final page = find.byType(Scrollable).first;

void main() {
  testWidgets('the full check asks for both sides of the Fayda, three faces and the FAN', (tester) async {
    await tester.pumpWidget(screen(const VerificationScreen(), api('L1_BASIC')));
    await tester.pumpAndSettle();
    expect(find.text('Front of the ID'), findsOneWidget);
    expect(find.byKey(const Key('kyc.idBack')), findsOneWidget);
    for (final face in ['SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT']) {
      await tester.scrollUntilVisible(find.byKey(Key('kyc.face.$face')), 200, scrollable: page);
      expect(find.byKey(Key('kyc.face.$face')), findsOneWidget);
    }

    await tester.scrollUntilVisible(find.byKey(const Key('kyc.number')), -200, scrollable: page);
    expect(find.text('Fayda number (FAN)'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('kyc.number')), '1234');
    await tester.pump();
    expect(find.text('The FAN has 16 digits.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('kyc.number')), '1234 5678 9012 3456');
    await tester.pump();
    expect(find.text('The FAN has 16 digits.'), findsNothing);
    // Nothing is sent until every photo is in.
    final send = tester.widget<FilledButton>(find.byKey(const Key('kyc.submit')));
    expect(send.onPressed, isNull);
  });

  testWidgets('a passport has no back to photograph', (tester) async {
    await tester.pumpWidget(screen(const VerificationScreen(), api('L1_BASIC')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Passport'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('kyc.idBack')), findsNothing);
    expect(find.text('Fayda number (FAN)'), findsNothing);
  });

  testWidgets('the basic check asks for one photo of the ID', (tester) async {
    await tester.pumpWidget(screen(const VerificationScreen(), api('L0_PHONE')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('kyc.idPhoto')), findsOneWidget);
    expect(find.byKey(const Key('kyc.idBack')), findsNothing);
    expect(find.byKey(const Key('kyc.face.SELFIE_LEFT')), findsNothing);
  });

  test('reads a FAN however it is spaced', () {
    expect(fanLooksRight('1234 5678 9012 3456'), isTrue);
    expect(fanLooksRight('1234-5678-9012-3456'), isTrue);
    expect(fanLooksRight('123456789012345'), isFalse);
    expect(fanLooksRight('12345678901234AB'), isFalse);
  });
}
