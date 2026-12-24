import 'package:digital_ekub/app/app.dart';
import 'package:digital_ekub/app/launch.dart';
import 'package:digital_ekub/app/phone_permissions.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

/// A phone whose answers the test sets; records what was asked.
class FakePermissions implements DevicePermissions {
  FakePermissions(this.states, {this.answer = AccessState.granted});

  final Map<PhoneAccess, AccessState> states;
  final AccessState answer;
  final requested = <PhoneAccess>[];
  final opened = <PhoneAccess>[];

  @override
  Future<AccessState> status(PhoneAccess access) async => states[access] ?? AccessState.unavailable;

  @override
  Future<AccessState> request(PhoneAccess access) async {
    requested.add(access);
    return states[access] = answer;
  }

  @override
  Future<void> openSettings(PhoneAccess access) async => opened.add(access);
}

Map<PhoneAccess, AccessState> allDenied() => {for (final a in PhoneAccess.values) a: AccessState.denied};

Widget firstRun(MemorySecretStore store, FakePermissions phone) => ProviderScope(
  overrides: [
    ...overrides(FakeApi(), store),
    initialOnboardedProvider.overrideWithValue(false),
    initialPermissionsAskedProvider.overrideWithValue(false),
    devicePermissionsProvider.overrideWithValue(phone),
  ],
  retry: (_, _) => null,
  child: const EkubApp(),
);

Future<void> frames(WidgetTester tester, [int n = 12]) async {
  for (var i = 0; i < n; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> passWelcome(WidgetTester tester) async {
  await tester.pump(const Duration(milliseconds: 500));
  await tester.tap(find.byKey(const ValueKey('onboarding-sign-in')));
  await frames(tester);
}

void main() {
  testWidgets('after the welcome pages the phone set-up is asked once; "Not now" asks nothing', (tester) async {
    final store = MemorySecretStore();
    final phone = FakePermissions(allDenied());
    await tester.pumpWidget(firstRun(store, phone));
    await passWelcome(tester);

    expect(find.text('Set up your phone'), findsOneWidget);
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Camera'), findsOneWidget);
    expect(find.text('Photos and files'), findsOneWidget);
    await tester.tap(find.byKey(const Key('permissions.later')));
    await frames(tester);

    expect(find.text('Set up your phone'), findsNothing);
    expect(phone.requested, isEmpty);
    expect(store.values[PermissionsAskedController.storageKey], '1');
    // The app carries on to sign-in as usual.
    expect(find.byKey(const ValueKey('login')), findsOneWidget);
  });

  testWidgets('"Allow" asks the phone for each access that is still off', (tester) async {
    final phone = FakePermissions({...allDenied(), PhoneAccess.camera: AccessState.granted});
    await tester.pumpWidget(firstRun(MemorySecretStore(), phone));
    await passWelcome(tester);

    expect(find.text('Camera'), findsNothing); // Already allowed: not listed.
    await tester.tap(find.byKey(const Key('permissions.allow')));
    await frames(tester);
    expect(phone.requested, [PhoneAccess.notifications, PhoneAccess.photos]);
  });

  testWidgets('nothing is asked when the phone already allows everything', (tester) async {
    final phone = FakePermissions({for (final a in PhoneAccess.values) a: AccessState.granted});
    final store = MemorySecretStore();
    await tester.pumpWidget(firstRun(store, phone));
    await passWelcome(tester);
    expect(find.text('Set up your phone'), findsNothing);
    expect(store.values[PermissionsAskedController.storageKey], '1');
  });

  testWidgets('a refused camera explains and offers the phone settings; a granted one goes straight on', (
    tester,
  ) async {
    final phone = FakePermissions(allDenied(), answer: AccessState.denied);
    bool? result;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [devicePermissionsProvider.overrideWithValue(phone)],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          locale: const Locale('en'),
          home: Consumer(
            builder: (context, ref, _) => Scaffold(
              body: TextButton(
                onPressed: () async => result = await ensureAccess(context, ref, PhoneAccess.camera),
                child: const Text('photo'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('photo'));
    await tester.pumpAndSettle();
    expect(phone.requested, [PhoneAccess.camera]);
    expect(find.text('Camera is off for Digital Ekub'), findsOneWidget);
    await tester.tap(find.byKey(const Key('permissions.settings')));
    await tester.pumpAndSettle();
    expect(phone.opened, [PhoneAccess.camera]);
    expect(result, isFalse);

    phone.states[PhoneAccess.camera] = AccessState.granted;
    await tester.tap(find.text('photo'));
    await tester.pumpAndSettle();
    expect(result, isTrue);
    expect(phone.requested, [PhoneAccess.camera]); // Not asked again.
  });
}
