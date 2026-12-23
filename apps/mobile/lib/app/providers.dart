import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/device.dart';
import '../core/auth/tokens.dart';
import '../core/net/auth_interceptor.dart';
import '../core/net/commands.dart';
import '../core/net/read_cache.dart';
import '../core/push/push.dart';
import '../core/security/pinning.dart';
import '../core/storage/secret_store.dart';
import 'acting.dart';
import 'env.dart';
import 'lite_mode.dart';
import 'session.dart';

/// Set in main() (and in tests) before the app starts.
final envProvider = Provider<AppEnv>((ref) => throw UnimplementedError('envProvider'));
final secretStoreProvider = Provider<SecretStore>((ref) => throw UnimplementedError('secretStoreProvider'));
final deviceProvider = Provider<DeviceIdentity>((ref) => throw UnimplementedError('deviceProvider'));

/// Overridable for tests: the read cache, push and the HTTP transport.
final cacheStoreProvider = Provider<CacheStore>((ref) => MemoryCacheStore());
final pushServiceProvider = Provider<PushService>((ref) => const NoPushService());
final httpAdapterProvider = Provider<HttpClientAdapter?>((ref) => null);

final tokenStoreProvider = Provider<TokenStore>((ref) => TokenStore(ref.watch(secretStoreProvider)));

/// Whether the API answered the last request (false: the app is showing saved data).
final reachableProvider = NotifierProvider<Reachability, bool>(Reachability.new);

class Reachability extends Notifier<bool> {
  @override
  bool build() => true;

  void report(bool reachable) {
    if (state != reachable) state = reachable;
  }
}

/// The HTTP stack: one Dio with auth, read cache and language headers, plus a bare Dio for the
/// token refresh. Built once per app run.
class ApiStack {
  ApiStack({required this.dio, required this.auth});

  final Dio dio;
  final AuthInterceptor auth;
}

final apiStackProvider = Provider<ApiStack>((ref) {
  final env = ref.watch(envProvider);
  final adapter = ref.watch(httpAdapterProvider);
  Dio make() {
    final dio = Dio(
      BaseOptions(
        baseUrl: env.apiUrl,
        connectTimeout: const Duration(seconds: 15),
        sendTimeout: const Duration(seconds: 30),
        receiveTimeout: const Duration(seconds: 30),
        headers: {'Accept': 'application/json'},
      ),
    );
    if (adapter != null) {
      dio.httpClientAdapter = adapter;
    } else if (!kIsWeb) {
      dio.httpClientAdapter = pinnedAdapter(env.pins);
    }
    return dio;
  }

  final auth = AuthInterceptor(
    tokens: ref.watch(tokenStoreProvider),
    refreshClient: make(),
    onSessionEnded: (reason) => ref.read(sessionProvider.notifier).ended(reason),
  );
  final dio = make();
  dio.interceptors.addAll([
    InterceptorsWrapper(
      onRequest: (options, handler) {
        options.headers['Accept-Language'] = ref.read(localeProvider)?.languageCode ?? 'am';
        options.headers.addAll(onBehalfHeaders(ref.read(actingForProvider), options.uri.path));
        handler.next(options);
      },
    ),
    auth,
    ReadCacheInterceptor(
      store: ref.watch(cacheStoreProvider),
      onReachability: (r) => ref.read(reachableProvider.notifier).report(r),
      isLite: () => ref.read(liteModeProvider),
      liteReuseFor: LiteLimits.reuseFor,
    ),
  ]);
  auth.client = dio;
  ref.onDispose(dio.close);
  return ApiStack(dio: dio, auth: auth);
});

/// The generated API client over the app's Dio.
final apiProvider = Provider<EkubApi>((ref) => EkubApi(ref.watch(apiStackProvider).dio));

/// Commands with persisted idempotency keys.
final commandsProvider = Provider<Commands>((ref) => Commands(CommandKeys(ref.watch(secretStoreProvider))));

/// The API for data that belongs to the signed-in customer: providers that read through this
/// are rebuilt when the session changes, so one customer never sees another's data.
EkubApi sessionApi(Ref ref) {
  ref.watch(sessionProvider);
  // Acting for a relative is another account: nothing read for one is shown for the other.
  ref.watch(actingForProvider);
  return ref.watch(apiProvider);
}
