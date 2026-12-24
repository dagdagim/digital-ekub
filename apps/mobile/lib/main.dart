import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';

import 'app/app.dart';
import 'app/env.dart';
import 'app/launch.dart';
import 'app/lite_mode.dart';
import 'app/theme_mode.dart';
import 'app/phone_permissions.dart';
import 'app/providers.dart';
import 'app/session.dart';
import 'core/auth/device.dart';
import 'core/auth/tokens.dart';
import 'core/net/problem.dart';
import 'core/net/read_cache.dart';
import 'core/net/sealed_cache.dart';
import 'core/push/push.dart';
import 'core/storage/secret_store.dart';
import 'shared/guide.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final env = AppEnv.fromDefines();
  final secrets = DeviceSecretStore();
  final device = await DeviceIdentity.load(secrets, appVersion: env.appVersion);
  // Signed in only while the refresh token can still renew the session.
  final stored = await TokenStore(secrets).read();
  final signedIn = stored != null && stored.refreshUsable(DateTime.now());
  final language = await secrets.read(LocaleController.storageKey);
  // The welcome pages show once per install, and never to someone already signed in.
  final onboarded = signedIn || await secrets.read(OnboardingController.storageKey) != null;
  final cacheDir = await getApplicationSupportDirectory();
  final guides = await GuideMemory.load(secrets.read);
  final lite = await secrets.read(LiteModeController.storageKey) != null;
  final themeMode = ThemeModeController.parse(await secrets.read(ThemeModeController.storageKey));
  final permissionsAsked = await secrets.read(PermissionsAskedController.storageKey) != null;
  // Android builds start Firebase from android/app/google-services.json; elsewhere push needs the
  // FCM_* dart-defines. Without either, push is off and screens refresh when opened.
  final PushService push = env.push != null || defaultTargetPlatform == TargetPlatform.android
      ? FcmPushService(env.push)
      : const NoPushService();

  runApp(
    ProviderScope(
      overrides: [
        envProvider.overrideWithValue(env),
        secretStoreProvider.overrideWithValue(secrets),
        deviceProvider.overrideWithValue(device),
        cacheStoreProvider.overrideWithValue(SealedCacheStore(FileCacheStore(cacheDir), secrets)),
        pushServiceProvider.overrideWithValue(push),
        devicePermissionsProvider.overrideWithValue(PluginDevicePermissions(push)),
        initialPermissionsAskedProvider.overrideWithValue(permissionsAsked),
        initialSessionProvider.overrideWithValue(signedIn ? SessionStatus.signedIn : SessionStatus.signedOut),
        initialLocaleProvider.overrideWithValue(language == null ? null : Locale(language)),
        showSplashProvider.overrideWithValue(true),
        initialOnboardedProvider.overrideWithValue(onboarded),
        guidesOnProvider.overrideWithValue(true),
        initialGuidesProvider.overrideWithValue(guides),
        initialLiteModeProvider.overrideWithValue(lite),
        initialThemeModeProvider.overrideWithValue(themeMode),
      ],
      // Retry reads only when the network failed; an answer from the API is final.
      retry: (count, error) => count < 3 && ApiProblem.from(error).isTransport ? Duration(seconds: 1 << count) : null,
      child: const EkubApp(),
    ),
  );
}
