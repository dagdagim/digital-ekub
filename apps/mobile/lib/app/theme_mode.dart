import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'providers.dart';

/// Read in main() from the keystore; light until the member picks dark.
final initialThemeModeProvider = Provider<ThemeMode>((ref) => ThemeMode.light);

final themeModeProvider = NotifierProvider<ThemeModeController, ThemeMode>(ThemeModeController.new);

/// Light or dark, chosen in Profile. Light is the default whatever the phone is set to, so the
/// app looks the same for everyone until they choose; the choice is kept on the phone.
class ThemeModeController extends Notifier<ThemeMode> {
  static const storageKey = 'ekub.theme_mode';

  /// What main() passes on from the keystore: only an explicit "dark" changes the default.
  static ThemeMode parse(String? stored) => stored == 'dark' ? ThemeMode.dark : ThemeMode.light;

  @override
  ThemeMode build() => ref.read(initialThemeModeProvider);

  Future<void> set(ThemeMode mode) async {
    final next = mode == ThemeMode.dark ? ThemeMode.dark : ThemeMode.light;
    if (state == next) return;
    state = next;
    final store = ref.read(secretStoreProvider);
    if (next == ThemeMode.dark) {
      await store.write(storageKey, 'dark');
    } else {
      await store.delete(storageKey);
    }
  }
}
