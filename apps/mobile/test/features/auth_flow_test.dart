import 'package:digital_ekub/app/router.dart' show EkubNavBar;
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

void main() {
  late FakeApi api;
  late MemorySecretStore store;

  setUp(() {
    api = FakeApi()
      ..on('GET /api/v1/users/me', (_) => Reply.problem(404, 'NOT_FOUND'))
      ..on('GET /api/v1/contributions', (_) => Reply(200, page([])))
      ..on('GET /api/v1/contribution-records/pending-attestation', (_) => const Reply(200, []))
      ..on('GET /api/v1/ekubs', (_) => Reply(200, page([])))
      ..on('POST /api/v1/auth/logout', (_) => const Reply(204));
    store = MemorySecretStore();
  });

  Map<String, Object?> authResponse() => {
    'tokens': tokensJson(1),
    'user': {
      'id': 'u1',
      'phoneMasked': '+2519****4567',
      'status': 'ACTIVE',
      'kycLevel': 'L0_PHONE',
      'preferredLocale': 'en',
    },
  };

  testWidgets('sign in from a new device (PIN, then SMS code), see home, sign out', (tester) async {
    api
      ..on(
        'POST /api/v1/auth/login',
        (_) => const Reply(202, {
          'challengeId': 'ch1',
          'expiresAt': '2026-12-18T10:05:00Z',
          'resendAvailableAt': '2026-12-18T10:01:00Z',
          'reason': 'NEW_DEVICE',
        }),
      )
      ..on(
        'POST /api/v1/auth/verify-otp',
        (_) => const Reply(200, {
          'continuationToken': 'cont-1',
          'purpose': 'LOGIN_NEW_DEVICE',
          'expiresAt': '2026-12-18T10:05:00Z',
        }),
      )
      ..on('POST /api/v1/auth/login/device-verified', (_) => Reply(200, authResponse()));

    await tester.pumpWidget(app(api, store));
    await tester.pumpAndSettle();
    expect(find.text('Sign in'), findsWidgets);

    // Validation before anything is sent.
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pump();
    expect(find.textContaining('Enter an Ethiopian mobile number'), findsOneWidget);
    expect(api.seen, isEmpty);

    await tester.enterText(find.byKey(const Key('auth.phone')), '0911 234 567');
    await tester.enterText(find.byKey(const Key('auth.pin')), '135790');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();
    final login = api.calls('POST', '/api/v1/auth/login').single.body! as Map;
    expect(login['phone'], '+251911234567');
    expect((login['device'] as Map)['installationId'], testDevice.installationId);
    expect(find.textContaining('This phone is new'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('auth.code')), '123456');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/auth/login/device-verified').single.body, {'continuationToken': 'cont-1'});
    expect(await store.read('ekub.tokens'), contains('refresh-1'));
    expect(find.byType(EkubNavBar), findsOneWidget);
    expect(find.text('Selam'), findsOneWidget);
    expect(api.calls('GET', '/api/v1/ekubs').single.header('Authorization'), 'Bearer access-1');

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.byKey(const Key('profile.signOut')), 200);
    await tester.tap(find.byKey(const Key('profile.signOut')));
    await tester.pumpAndSettle();
    expect(api.calls('POST', '/api/v1/auth/logout'), hasLength(1));
    expect(await store.read('ekub.tokens'), isNull);
    expect(find.byKey(const Key('auth.phone')), findsOneWidget);
  });

  testWidgets('a wrong PIN shows the API message and stays on sign-in', (tester) async {
    api.on('POST /api/v1/auth/login', (_) => Reply.problem(401, 'INVALID_CREDENTIALS'));
    await tester.pumpWidget(app(api, store));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('auth.phone')), '0911234567');
    await tester.enterText(find.byKey(const Key('auth.pin')), '000000');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();
    expect(find.text('Wrong phone number or PIN.'), findsOneWidget);
    expect(find.byType(EkubNavBar), findsNothing);
    expect(await store.read('ekub.tokens'), isNull);
  });

  testWidgets('register: SMS code, then PIN and terms, then signed in', (tester) async {
    api
      ..on(
        'POST /api/v1/auth/register',
        (_) => const Reply(202, {
          'challengeId': 'ch2',
          'expiresAt': '2026-12-18T10:05:00Z',
          'resendAvailableAt': '2026-12-18T10:01:00Z',
        }),
      )
      ..on(
        'POST /api/v1/auth/verify-otp',
        (_) => const Reply(200, {
          'continuationToken': 'cont-2',
          'purpose': 'REGISTRATION',
          'expiresAt': '2026-12-18T10:05:00Z',
        }),
      )
      ..on('POST /api/v1/auth/register/complete', (_) => Reply(201, authResponse()));
    await tester.pumpWidget(app(api, store));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Create an account'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('auth.phone')), '0712345678');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('auth.code')), '654321');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('auth.newPin')), '246813');
    await tester.enterText(find.byKey(const Key('auth.confirmPin')), '246813');
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pump();
    expect(find.text('Accept the terms to continue.'), findsOneWidget);
    expect(api.calls('POST', '/api/v1/auth/register/complete'), isEmpty);

    await tester.tap(find.byKey(const Key('auth.terms')));
    await tester.tap(find.byKey(const Key('auth.submit')));
    await tester.pumpAndSettle();
    final complete = api.calls('POST', '/api/v1/auth/register/complete').single.body! as Map;
    expect(complete['continuationToken'], 'cont-2');
    expect(complete['acceptedTermsVersion'], '2026-12-01');
    expect(find.byType(EkubNavBar), findsOneWidget);
  });
}
