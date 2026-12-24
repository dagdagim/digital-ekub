import 'package:flutter/foundation.dart';

/// Build-time configuration, from `--dart-define` (no secrets: the app holds none).
///
/// ```sh
/// flutter run --dart-define=API_URL=https://api.example.et \
///   --dart-define=API_PINS=PRIMARY_PIN,BACKUP_PIN   # base64 SHA-256 of each SubjectPublicKeyInfo
/// ```
///
/// Push settings (FCM_*) are listed in the README.
class AppEnv {
  const AppEnv({
    required this.apiUrl,
    this.webUrl = 'http://localhost:3200',
    this.pins = const {},
    this.termsVersion = '2026-12-01',
    this.privacyVersion = '2026-12-01',
    this.appVersion,
    this.push,
  });

  factory AppEnv.fromDefines() {
    const api = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3000');
    const pins = String.fromEnvironment('API_PINS');
    final env = AppEnv(
      apiUrl: api,
      webUrl: const String.fromEnvironment('WEB_URL', defaultValue: 'http://localhost:3200'),
      pins: pins.split(',').map((p) => p.trim()).where((p) => p.isNotEmpty).toSet(),
      termsVersion: const String.fromEnvironment('TERMS_VERSION', defaultValue: '2026-12-01'),
      privacyVersion: const String.fromEnvironment('PRIVACY_VERSION', defaultValue: '2026-12-01'),
      appVersion: const String.fromEnvironment('APP_VERSION', defaultValue: '0.1.0'),
      push: PushConfig.fromDefines(),
    );
    env.check(release: kReleaseMode);
    return env;
  }

  /// Base URL of the API, without `/api/v1`.
  final String apiUrl;

  /// The customer website, for links people share (a public Ekub, an invitation to the app).
  final String webUrl;

  /// Public-key pins for the API host; empty only for local development.
  final Set<String> pins;

  /// The terms and privacy versions this build shows and the customer accepts.
  final String termsVersion;
  final String privacyVersion;
  final String? appVersion;

  /// Firebase Cloud Messaging; null disables push (the app still works, it refetches on open).
  final PushConfig? push;

  /// Release builds talk to the API only over HTTPS and only with pins.
  void check({required bool release}) {
    if (!release) return;
    if (!apiUrl.startsWith('https://')) throw StateError('API_URL must be https in release builds');
    if (pins.length < 2) throw StateError('API_PINS needs a primary and a backup pin in release builds');
  }
}

/// Firebase settings for push; all four are needed.
class PushConfig {
  const PushConfig({
    required this.apiKey,
    required this.appId,
    required this.messagingSenderId,
    required this.projectId,
  });

  static PushConfig? fromDefines() {
    const apiKey = String.fromEnvironment('FCM_API_KEY');
    const appId = String.fromEnvironment('FCM_APP_ID');
    const sender = String.fromEnvironment('FCM_SENDER_ID');
    const project = String.fromEnvironment('FCM_PROJECT_ID');
    if (apiKey.isEmpty || appId.isEmpty || sender.isEmpty || project.isEmpty) return null;
    return const PushConfig(apiKey: apiKey, appId: appId, messagingSenderId: sender, projectId: project);
  }

  final String apiKey;
  final String appId;
  final String messagingSenderId;
  final String projectId;
}
