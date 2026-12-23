import 'package:digital_ekub/app/session.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:digital_ekub/shared/guide.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Widget guided(SecretStore store, {GuideMemory memory = const GuideMemory(), bool on = true}) => ProviderScope(
  overrides: [
    ...overrides(FakeApi(), store, session: SessionStatus.signedIn),
    guidesOnProvider.overrideWithValue(on),
    initialGuidesProvider.overrideWithValue(memory),
  ],
  child: MaterialApp(
    locale: const Locale('en'),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: [AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
    home: ScreenGuide(
      id: 'test',
      steps: (_) => const [
        GuideStep('The pot', 'What one member receives.', target: 'pot'),
        GuideStep('Your turn', 'When the pot is yours.'),
      ],
      child: Scaffold(
        appBar: AppBar(actions: const [GuideButton()]),
        body: const Center(
          child: GuideTarget(id: 'pot', child: Text('30,000 birr')),
        ),
      ),
    ),
  ),
);

void main() {
  testWidgets('opens by itself once; Next, Back and Done walk through it', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(guided(store));
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pumpAndSettle();

    expect(find.text('The pot'), findsOneWidget);
    expect(find.text('1 of 2'), findsOneWidget);
    expect(find.byKey(const Key('guide.back')), findsNothing);

    await tester.tap(find.byKey(const Key('guide.next')));
    await tester.pumpAndSettle();
    expect(find.text('Your turn'), findsOneWidget);
    expect(find.text('2 of 2'), findsOneWidget);

    await tester.tap(find.byKey(const Key('guide.back')));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsOneWidget);

    await tester.tap(find.byKey(const Key('guide.next')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Got it'));
    await tester.pumpAndSettle();
    expect(find.text('Your turn'), findsNothing);
    expect(await store.read(GuideMemory.seenKey), 'test');
  });

  testWidgets('Skip closes it; the help button opens it again', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(guided(store));
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('guide.skip')));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsNothing);
    expect(await store.read(GuideMemory.seenKey), 'test');

    await tester.tap(find.byKey(const Key('guide.open')));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsOneWidget);
  });

  testWidgets('a guide already seen, or tips turned off, does not open by itself', (tester) async {
    await tester.pumpWidget(guided(MemorySecretStore(), memory: const GuideMemory(seen: {'test'})));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsNothing);

    await tester.pumpWidget(guided(MemorySecretStore(), memory: const GuideMemory(off: true)));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsNothing);
  });

  testWidgets('"Don\'t show tips again" turns every guide off', (tester) async {
    final store = MemorySecretStore();
    await tester.pumpWidget(guided(store));
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('guide.off')));
    await tester.pumpAndSettle();
    expect(find.text('The pot'), findsNothing);
    expect(await store.read(GuideMemory.offKey), '1');
  });

  test('remembers what was seen between launches', () async {
    final store = MemorySecretStore();
    await store.write(GuideMemory.seenKey, 'home,ekubs');
    await store.write(GuideMemory.offKey, '1');
    final memory = await GuideMemory.load(store.read);
    expect(memory.seen, {'home', 'ekubs'});
    expect(memory.off, isTrue);
    expect((await GuideMemory.load(MemorySecretStore().read)).seen, isEmpty);
  });
}
