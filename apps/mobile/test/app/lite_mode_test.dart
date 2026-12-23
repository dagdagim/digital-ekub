import 'package:digital_ekub/app/lite_mode.dart';
import 'package:digital_ekub/app/providers.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('lite mode asks for smaller pages but never more than asked', () {
    expect(LiteLimits.page(false, 50), 50);
    expect(LiteLimits.page(true, 50), LiteLimits.pageSize);
    expect(LiteLimits.page(true, 10), 10);
  });

  test('the choice is kept on the phone and cleared when turned off', () async {
    final store = MemorySecretStore();
    final container = ProviderContainer(overrides: [secretStoreProvider.overrideWithValue(store)]);
    addTearDown(container.dispose);
    expect(container.read(liteModeProvider), isFalse);

    await container.read(liteModeProvider.notifier).set(true);
    expect(container.read(liteModeProvider), isTrue);
    expect(store.values[LiteModeController.storageKey], '1');

    await container.read(liteModeProvider.notifier).set(false);
    expect(container.read(liteModeProvider), isFalse);
    expect(store.values.containsKey(LiteModeController.storageKey), isFalse);
  });

  test('starts in the mode read at launch', () {
    final container = ProviderContainer(
      overrides: [
        secretStoreProvider.overrideWithValue(MemorySecretStore()),
        initialLiteModeProvider.overrideWithValue(true),
      ],
    );
    addTearDown(container.dispose);
    expect(container.read(liteModeProvider), isTrue);
  });
}
