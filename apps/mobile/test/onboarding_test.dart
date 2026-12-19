import 'package:digital_ekub/app/app.dart';
import 'package:digital_ekub/app/launch.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_api.dart';
import 'support/harness.dart';

Widget firstRun(MemorySecretStore store, {bool splash = false}) => ProviderScope(
  overrides: [
    ...overrides(FakeApi(), store),
    initialOnboardedProvider.overrideWithValue(false),
    showSplashProvider.overrideWithValue(splash),
  ],
  retry: (_, _) => null,
  child: const EkubApp(),
);

/// Lets an animation run out; the pages keep looping, so this never waits to settle.
Future<void> frames(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

void main() {
  testWidgets('a first run shows the welcome pages, then registration, and remembers it', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(firstRun(store));
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.text('Save together, with people you trust'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('onboarding-next')));
    await frames(tester);
    expect(find.text('Every payment, on the record'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('onboarding-next')));
    await frames(tester);
    expect(find.text('Everyone receives the pot once'), findsOneWidget);

    // The last page offers the account.
    await tester.tap(find.byKey(const ValueKey('onboarding-next')));
    await frames(tester);
    expect(find.byKey(const ValueKey('onboarding-next')), findsNothing);
    expect(find.byKey(const ValueKey('register')), findsOneWidget);
    expect(store.values[OnboardingController.storageKey], '1');
  });

  testWidgets('"I already have an account" goes to sign-in', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(firstRun(store));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.byKey(const ValueKey('onboarding-sign-in')));
    await frames(tester);
    expect(find.byKey(const ValueKey('login')), findsOneWidget);
  });

  testWidgets('the splash plays over the first screen, then gets out of the way', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(firstRun(store, splash: true));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Digital Ekub'), findsWidgets);
    await tester.pump(const Duration(seconds: 3));
    await tester.tap(find.byKey(const ValueKey('onboarding-next')));
    await frames(tester);
    expect(find.text('Every payment, on the record'), findsOneWidget);
  });
}
