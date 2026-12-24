import 'dart:typed_data';

import 'package:digital_ekub/app/phone_permissions.dart';
import 'package:digital_ekub/features/profile/liveness/liveness_screen.dart';
import 'package:digital_ekub/features/profile/verification_screen.dart';
import 'package:digital_ekub/shared/sharpness.dart';
import 'package:digital_ekub/shared/upload.dart';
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

/// A phone that allows the camera.
class CameraAllowed implements DevicePermissions {
  @override
  Future<AccessState> status(PhoneAccess access) async => AccessState.granted;
  @override
  Future<AccessState> request(PhoneAccess access) async => AccessState.granted;
  @override
  Future<void> openSettings(PhoneAccess access) async {}
}

/// A 1×1 PNG: what the fake camera "takes".
final pixel = Uint8List.fromList([
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, //
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
  0x89, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0xF8, 0xCF, 0xC0, 0xF0,
  0x1F, 0x00, 0x05, 0x00, 0x01, 0xFF, 0x89, 0x99, 0x3D, 0x1D, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
]);

void main() {
  testWidgets('the full check asks for both sides of the Fayda, a live face check and the FAN', (tester) async {
    await tester.pumpWidget(screen(const VerificationScreen(), api('L1_BASIC')));
    await tester.pumpAndSettle();
    expect(find.text('Front of the ID'), findsOneWidget);
    expect(find.byKey(const Key('kyc.idBack')), findsOneWidget);
    await tester.scrollUntilVisible(find.byKey(const Key('kyc.live.start')), 200, scrollable: page);
    expect(find.text('Live face check'), findsOneWidget);
    expect(find.byKey(const Key('kyc.face.SELFIE_LEFT')), findsNothing);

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
    expect(find.byKey(const Key('kyc.live')), findsNothing);
  });

  testWidgets('a finished live check shows its face photo and can be done again', (tester) async {
    var runs = 0;
    await tester.pumpWidget(
      screen(
        const VerificationScreen(),
        api('L1_BASIC'),
        extra: [
          devicePermissionsProvider.overrideWithValue(CameraAllowed()),
          livenessRunnerProvider.overrideWithValue((_) async {
            runs++;
            return LivenessResult(
              checkId: 'c1',
              expiresAt: DateTime.now().add(const Duration(minutes: 30)),
              selfieFileId: 'f0',
              frames: const [('BLINK', 'f1'), ('TURN_LEFT', 'f2'), ('SMILE', 'f3'), ('LOOK_UP', 'f4')],
              preview: pixel,
            );
          }),
        ],
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('kyc.live.start')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('kyc.live.start')));
    await tester.pumpAndSettle();
    expect(runs, 1);
    expect(find.text('Face check done'), findsOneWidget);
    expect(find.byKey(const Key('kyc.live.again')), findsOneWidget);
  });

  testWidgets('a blurry ID photo is held back once; the second blurry one is sent', (tester) async {
    final fake = api('L0_PHONE');
    var judged = 0;
    await tester.pumpWidget(
      screen(
        const VerificationScreen(),
        fake,
        extra: [
          devicePermissionsProvider.overrideWithValue(CameraAllowed()),
          photoPickerProvider.overrideWithValue(
            ({required camera, lite = false}) async =>
                PickedFile(bytes: pixel, contentType: 'image/png', name: 'id.png'),
          ),
          blurryPhotoProvider.overrideWithValue((_) async {
            judged++;
            return true;
          }),
        ],
      ),
    );
    await tester.pumpAndSettle();
    final take = find.descendant(of: find.byKey(const Key('kyc.idPhoto')), matching: find.byType(OutlinedButton));
    await tester.ensureVisible(take);
    await tester.pumpAndSettle();
    await tester.tap(take);
    await tester.pumpAndSettle();
    expect(judged, 1);
    expect(find.byKey(const Key('photo.blurry')), findsOneWidget);
    expect(fake.calls('POST', '/api/v1/files/upload-intents'), isEmpty);

    await tester.tap(take);
    await tester.pumpAndSettle();
    expect(judged, 2);
    expect(find.byKey(const Key('photo.blurry')), findsNothing);
    // Sent anyway: the upload starts.
    expect(fake.calls('POST', '/api/v1/files/upload-intents'), hasLength(1));
  });

  test('blurry means under the line, and photos too small to judge pass', () {
    expect(Sharpness.blurryBelow, greaterThan(0));
    expect(Sharpness.score(Uint8List(4), 1, 1), isNull);
  });

  test('reads a FAN however it is spaced', () {
    expect(fanLooksRight('1234 5678 9012 3456'), isTrue);
    expect(fanLooksRight('1234-5678-9012-3456'), isTrue);
    expect(fanLooksRight('123456789012345'), isFalse);
    expect(fanLooksRight('12345678901234AB'), isFalse);
  });
}
