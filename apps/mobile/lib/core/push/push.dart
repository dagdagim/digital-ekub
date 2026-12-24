import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/services.dart';

import '../../app/env.dart';

/// Whether this phone shows Digital Ekub notifications.
enum PushPermission {
  /// Allowed: reminders appear on the phone.
  granted,

  /// Refused (or switched off in the phone's settings). The app works the same without.
  denied,

  /// No push in this build (local development, tests): nothing to ask.
  unavailable,
}

/// Push messages are a hint to refetch (docs/12): the message itself carries no money data,
/// the app reads the current state from the API.
abstract interface class PushService {
  /// The phone's current answer, without asking.
  Future<PushPermission> permission();

  /// Shows the phone's own permission prompt (Android 13+, iOS) and returns the answer. Where the
  /// phone will not ask again, the answer stays [PushPermission.denied]: use [openSettings].
  Future<PushPermission> requestPermission();

  /// Opens this app's notification settings on the phone, to switch notifications on there.
  Future<void> openSettings();

  /// Starts receiving pushes. [register] sends the device token to the API (again whenever it
  /// changes); [onMessage] gets each message's data while the app runs or is opened from one.
  Future<void> start({
    required Future<void> Function(String token) register,
    required void Function(Map<String, Object?> data) onMessage,
  });

  Future<void> stop();
}

/// No push configured (local development, tests): screens refresh when opened.
class NoPushService implements PushService {
  const NoPushService();

  @override
  Future<PushPermission> permission() async => PushPermission.unavailable;

  @override
  Future<PushPermission> requestPermission() async => PushPermission.unavailable;

  @override
  Future<void> openSettings() async {}

  @override
  Future<void> start({
    required Future<void> Function(String token) register,
    required void Function(Map<String, Object?> data) onMessage,
  }) async {}

  @override
  Future<void> stop() async {}
}

/// Firebase Cloud Messaging, by registration token.
///
/// firebase_messaging 17 deprecates the token calls in favour of Firebase Installation ID
/// registration, which targets messages differently and turns the token API off. The API's FCM
/// adapter sends to tokens (PushTokenDto.fcmToken), so both move together in a follow-up
/// (ADR 0007); until then the token API is used on purpose.
class FcmPushService implements PushService {
  /// With [config] (the FCM_* dart-defines) Firebase starts from those settings. Without, it
  /// starts from the app's own google-services.json (Android), and when the build has none, push
  /// is simply [PushPermission.unavailable].
  FcmPushService([this.config]);

  final PushConfig? config;
  final List<StreamSubscription<Object?>> _subscriptions = [];
  Future<FirebaseMessaging?>? _ready;

  /// MainActivity opens the system's notification settings for this app.
  static const _channel = MethodChannel('et.digitalekub/notifications');

  /// Starts Firebase once; null when this build carries no Firebase settings.
  Future<FirebaseMessaging?> _messaging() => _ready ??= _start();

  Future<FirebaseMessaging?> _start() async {
    final c = config;
    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp(
          options: c == null
              ? null
              : FirebaseOptions(
                  apiKey: c.apiKey,
                  appId: c.appId,
                  messagingSenderId: c.messagingSenderId,
                  projectId: c.projectId,
                ),
        );
      }
      return FirebaseMessaging.instance;
    } on Object {
      // No google-services.json in this build (or no Firebase on this platform): no push.
      return null;
    }
  }

  static PushPermission _from(AuthorizationStatus s) => switch (s) {
    AuthorizationStatus.authorized || AuthorizationStatus.provisional => PushPermission.granted,
    _ => PushPermission.denied,
  };

  @override
  Future<PushPermission> permission() async {
    final messaging = await _messaging();
    if (messaging == null) return PushPermission.unavailable;
    return _from((await messaging.getNotificationSettings()).authorizationStatus);
  }

  @override
  Future<PushPermission> requestPermission() async {
    final messaging = await _messaging();
    if (messaging == null) return PushPermission.unavailable;
    return _from((await messaging.requestPermission()).authorizationStatus);
  }

  @override
  Future<void> openSettings() async {
    try {
      await _channel.invokeMethod<void>('openSettings');
    } on MissingPluginException {
      // Not Android: nothing to open from here.
    }
  }

  /// Registers the token whatever the permission: the API only sends, the phone decides whether
  /// to show. Asking is left to the first-open prompt and the settings screen.
  @override
  Future<void> start({
    required Future<void> Function(String token) register,
    required void Function(Map<String, Object?> data) onMessage,
  }) async {
    final messaging = await _messaging();
    if (messaging == null) return;
    // ignore: deprecated_member_use, see the class comment.
    final token = await messaging.getToken();
    if (token != null) await register(token);
    _subscriptions
      // ignore: deprecated_member_use, see the class comment.
      ..add(messaging.onTokenRefresh.listen((t) => unawaited(register(t))))
      ..add(FirebaseMessaging.onMessage.listen((m) => onMessage(m.data)))
      ..add(FirebaseMessaging.onMessageOpenedApp.listen((m) => onMessage(m.data)));
    final initial = await messaging.getInitialMessage();
    if (initial != null) onMessage(initial.data);
  }

  @override
  Future<void> stop() async {
    for (final s in _subscriptions) {
      await s.cancel();
    }
    _subscriptions.clear();
    // ignore: deprecated_member_use, see the class comment.
    if (Firebase.apps.isNotEmpty) await FirebaseMessaging.instance.deleteToken();
  }
}
