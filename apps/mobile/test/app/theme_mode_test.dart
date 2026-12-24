import 'package:digital_ekub/app/providers.dart';
import 'package:digital_ekub/app/theme_mode.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  test('light is the default, whatever was stored before', () {
    expect(ThemeModeController.parse(null), ThemeMode.light);
    expect(ThemeModeController.parse('system'), ThemeMode.light);
    expect(ThemeModeController.parse('dark'), ThemeMode.dark);
  });

  test('dark is kept on the phone; light clears it', () async {
    final store = MemorySecretStore();
    final container = ProviderContainer(overrides: [secretStoreProvider.overrideWithValue(store)]);
    addTearDown(container.dispose);
    expect(container.read(themeModeProvider), ThemeMode.light);

    await container.read(themeModeProvider.notifier).set(ThemeMode.dark);
    expect(container.read(themeModeProvider), ThemeMode.dark);
    expect(store.values[ThemeModeController.storageKey], 'dark');

    await container.read(themeModeProvider.notifier).set(ThemeMode.light);
    expect(container.read(themeModeProvider), ThemeMode.light);
    expect(store.values.containsKey(ThemeModeController.storageKey), isFalse);
  });

  test('starts in the mode read at launch', () {
    final container = ProviderContainer(
      overrides: [
        secretStoreProvider.overrideWithValue(MemorySecretStore()),
        initialThemeModeProvider.overrideWithValue(ThemeMode.dark),
      ],
    );
    addTearDown(container.dispose);
    expect(container.read(themeModeProvider), ThemeMode.dark);
  });
}
