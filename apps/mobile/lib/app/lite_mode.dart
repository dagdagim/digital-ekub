import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'providers.dart';

/// Read in main() from the keystore; `false` (full mode) until the member turns Lite mode on.
final initialLiteModeProvider = Provider<bool>((ref) => false);

final liteModeProvider = NotifierProvider<LiteModeController, bool>(LiteModeController.new);

/// Lite mode, for members on slow or expensive mobile data and older phones: smaller pages,
/// lighter photos, recently loaded data reused instead of fetched again, no animations and no
/// logos. The choice is kept on the phone.
class LiteModeController extends Notifier<bool> {
  static const storageKey = 'ekub.lite_mode';

  @override
  bool build() => ref.read(initialLiteModeProvider);

  Future<void> set(bool on) async {
    if (state == on) return;
    state = on;
    final store = ref.read(secretStoreProvider);
    if (on) {
      await store.write(storageKey, '1');
    } else {
      await store.delete(storageKey);
    }
  }
}

/// How lite mode shapes requests and uploads. Pure values, so they are easy to test.
abstract final class LiteLimits {
  /// Items per page in lite mode (lists otherwise ask for up to 50).
  static const pageSize = 15;

  /// Reuse data loaded this recently instead of fetching it again.
  static const reuseFor = Duration(seconds: 60);

  /// Photos (ID cards, receipts) stay readable at this size and are about a third of the bytes.
  static const photoMaxSide = 1600.0;
  static const photoQuality = 70;

  static int page(bool lite, int normal) => lite && normal > pageSize ? pageSize : normal;
}
