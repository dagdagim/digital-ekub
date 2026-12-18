import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/tokens.dart';
import 'providers.dart';

enum SessionStatus { signedOut, signedIn }

/// Read in main() from the keystore before the first frame.
final initialSessionProvider = Provider<SessionStatus>((ref) => SessionStatus.signedOut);

final sessionProvider = NotifierProvider<SessionController, SessionStatus>(SessionController.new);

class SessionController extends Notifier<SessionStatus> {
  /// Why the API ended the last session (shown on the sign-in screen), if it did.
  String? endedReason;

  @override
  SessionStatus build() => ref.read(initialSessionProvider);

  Future<void> signedIn(TokensResponse tokens) async {
    await ref.read(tokenStoreProvider).save(Tokens.fromResponse(tokens));
    endedReason = null;
    state = SessionStatus.signedIn;
  }

  /// Ends the session on the API (best effort) and forgets everything local.
  Future<void> signOut({bool everywhere = false}) async {
    final api = ref.read(apiProvider);
    try {
      if (everywhere) {
        await api.auth.logoutAll();
      } else {
        await api.auth.logout();
      }
    } on Object {
      // Offline or already ended: the local sign-out still happens.
    }
    await _forget();
  }

  /// The API ended the session (revoked, expired, token reuse).
  void ended(String reason) {
    endedReason = reason;
    unawaited(_forget());
  }

  Future<void> _forget() async {
    await ref.read(tokenStoreProvider).clear();
    await ref.read(cacheStoreProvider).clear();
    try {
      await ref.read(pushServiceProvider).stop();
    } on Object {
      // Push is best effort.
    }
    state = SessionStatus.signedOut;
  }
}

/// The app language: Amharic by default, English on request (docs/16: l10n am/en).
final initialLocaleProvider = Provider<Locale?>((ref) => null);

final localeProvider = NotifierProvider<LocaleController, Locale?>(LocaleController.new);

class LocaleController extends Notifier<Locale?> {
  static const storageKey = 'ekub.locale';

  @override
  Locale? build() => ref.read(initialLocaleProvider);

  Future<void> set(Locale locale) async {
    state = locale;
    await ref.read(secretStoreProvider).write(storageKey, locale.languageCode);
  }
}
