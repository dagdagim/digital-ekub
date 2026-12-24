import 'package:digital_ekub/app/app.dart';
import 'package:digital_ekub/app/env.dart';
import 'package:digital_ekub/app/oromo_localizations.dart';
import 'package:digital_ekub/app/providers.dart';
import 'package:digital_ekub/app/session.dart';
import 'package:digital_ekub/core/auth/device.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:material_ui/material_ui.dart';

import 'fake_api.dart';

const testDevice = DeviceIdentity(installationId: '00000000-0000-4000-8000-000000000001', platform: 'ANDROID');

List<Override> overrides(FakeApi api, SecretStore store, {SessionStatus session = SessionStatus.signedOut}) => [
  envProvider.overrideWithValue(const AppEnv(apiUrl: 'https://api.test')),
  secretStoreProvider.overrideWithValue(store),
  deviceProvider.overrideWithValue(testDevice),
  httpAdapterProvider.overrideWithValue(api),
  initialSessionProvider.overrideWithValue(session),
  initialLocaleProvider.overrideWithValue(const Locale('en')),
];

/// The whole app over a fake API.
Widget app(FakeApi api, SecretStore store, {SessionStatus session = SessionStatus.signedOut}) => ProviderScope(
  overrides: overrides(api, store, session: session),
  retry: (_, _) => null,
  child: const EkubApp(),
);

/// One screen, signed in, in English.
Widget screen(Widget child, FakeApi api, {SecretStore? store, List<Override> extra = const []}) => ProviderScope(
  overrides: [
    ...overrides(api, store ?? MemorySecretStore(), session: SessionStatus.signedIn),
    ...extra,
  ],
  retry: (_, _) => null,
  child: MaterialApp(
    locale: const Locale('en'),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: [
      AppLocalizations.delegate,
      ...GlobalMaterialLocalizations.delegates,
      ...oromoFallbackDelegates,
    ],
    home: child,
  ),
);

Map<String, Object?> page(List<Object?> data) => {
  'data': data,
  'page': {'nextCursor': null, 'limit': 50},
};

Map<String, Object?> ekubJson(String id, String name) => {
  'id': id,
  'referenceCode': 'EK-$id',
  'name': name,
  'visibility': 'PRIVATE',
  'status': 'ACTIVE',
  'operatingMode': 'TRACKING',
  'contribution': {'amount': '1000.00', 'currency': 'ETB'},
  'frequency': 'MONTHLY',
  'maxMembers': 10,
  'memberCount': 7,
  'startDate': '2027-01-01',
  'myMembership': {'id': 'm-$id', 'role': 'MEMBER', 'status': 'ACTIVE', 'position': 3},
};
