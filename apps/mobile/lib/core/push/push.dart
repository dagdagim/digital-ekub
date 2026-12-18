import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import '../../app/env.dart';

/// Push messages are a hint to refetch (docs/12): the message itself carries no money data,
/// the app reads the current state from the API.
abstract interface class PushService {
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
  FcmPushService(this.config);

  final PushConfig config;
  final List<StreamSubscription<Object?>> _subscriptions = [];

  @override
  Future<void> start({
    required Future<void> Function(String token) register,
    required void Function(Map<String, Object?> data) onMessage,
  }) async {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp(
        options: FirebaseOptions(
          apiKey: config.apiKey,
          appId: config.appId,
          messagingSenderId: config.messagingSenderId,
          projectId: config.projectId,
        ),
      );
    }
    final messaging = FirebaseMessaging.instance;
    await messaging.requestPermission();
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
