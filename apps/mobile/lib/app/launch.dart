import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'providers.dart';

/// Whether the animated splash plays at start-up. Off unless main() turns it on, so tests and
/// embedded uses start on the first screen.
final showSplashProvider = Provider<bool>((ref) => false);

/// Whether this install has seen the welcome pages; true unless main() reads otherwise.
final initialOnboardedProvider = Provider<bool>((ref) => true);

final onboardingProvider = NotifierProvider<OnboardingController, bool>(OnboardingController.new);

/// Shown once per install, before the first sign-in.
class OnboardingController extends Notifier<bool> {
  static const storageKey = 'ekub.onboarded';

  @override
  bool build() => ref.read(initialOnboardedProvider);

  Future<void> complete() async {
    state = true;
    await ref.read(secretStoreProvider).write(storageKey, '1');
  }
}
