import 'package:api_client/api_client.dart';
import 'package:digital_ekub/core/auth/tokens.dart';
import 'package:digital_ekub/core/net/auth_interceptor.dart';
import 'package:digital_ekub/core/net/problem.dart';
import 'package:digital_ekub/core/net/read_cache.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';

void main() {
  late FakeApi api;
  late TokenStore tokens;
  late AuthInterceptor auth;
  late Dio dio;
  late List<String> ended;
  late List<bool> reachability;
  late MemoryCacheStore cache;

  Dio make() => Dio(BaseOptions(baseUrl: 'https://api.test'))..httpClientAdapter = api;

  Future<void> signIn(int n, {Duration access = const Duration(minutes: 15)}) =>
      tokens.save(Tokens.fromResponse(TokensResponse.fromJson(tokensJson(n, access: access))));

  setUp(() {
    api = FakeApi();
    tokens = TokenStore(MemorySecretStore());
    ended = [];
    reachability = [];
    cache = MemoryCacheStore();
    auth = AuthInterceptor(tokens: tokens, refreshClient: make(), onSessionEnded: ended.add);
    dio = make()..interceptors.addAll([auth, ReadCacheInterceptor(store: cache, onReachability: reachability.add)]);
    auth.client = dio;
  });

  EkubApi client() => EkubApi(dio);

  void meAnswers() {
    api.on('GET /api/v1/me', (r) {
      if (r.header('Authorization') == 'Bearer access-2') return const Reply(200, {'ok': 2});
      return Reply.problem(401, 'TOKEN_EXPIRED');
    });
  }

  test('sends the access token, and nothing on public operations', () async {
    await signIn(1);
    api
      ..on('GET /api/v1/me', (_) => const Reply(200, {}))
      ..on(
        'POST /api/v1/auth/pin/reset',
        (_) => const Reply(202, {
          'challengeId': 'c',
          'expiresAt': '2026-12-18T00:00:00Z',
          'resendAvailableAt': '2026-12-18T00:00:00Z',
        }),
      );
    await dio.get<Object?>('/api/v1/me');
    await client().auth.pinResetStart(body: const PinResetStartDto(phone: '+251911000000'));
    expect(api.seen.first.header('Authorization'), 'Bearer access-1');
    expect(api.seen.last.header('Authorization'), isNull);
  });

  test('concurrent 401 TOKEN_EXPIRED share one refresh and all succeed with the new token', () async {
    await signIn(1);
    meAnswers();
    api.on('POST /api/v1/auth/refresh', (r) async {
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect((r.body! as Map)['refreshToken'], 'refresh-1');
      return Reply(200, tokensJson(2));
    });
    final results = await Future.wait([for (var i = 0; i < 4; i++) dio.get<Object?>('/api/v1/me')]);
    expect(results.map((r) => r.data), everyElement({'ok': 2}));
    expect(api.calls('POST', '/api/v1/auth/refresh'), hasLength(1));
    final stored = await tokens.read();
    expect(stored!.refresh, 'refresh-2', reason: 'the rotated refresh token is kept');
    expect(ended, isEmpty);
  });

  test('an expired access token is refreshed before the request, once for concurrent requests', () async {
    await signIn(1, access: const Duration(seconds: -1));
    meAnswers();
    api.on('POST /api/v1/auth/refresh', (_) async {
      await Future<void>.delayed(const Duration(milliseconds: 20));
      return Reply(200, tokensJson(2));
    });
    await Future.wait([dio.get<Object?>('/api/v1/me'), dio.get<Object?>('/api/v1/me')]);
    expect(api.calls('POST', '/api/v1/auth/refresh'), hasLength(1));
    expect(api.calls('GET', '/api/v1/me').map((s) => s.header('Authorization')), everyElement('Bearer access-2'));
  });

  test('a rejected refresh ends the session once and clears the tokens', () async {
    await signIn(1);
    meAnswers();
    api.on('POST /api/v1/auth/refresh', (_) => Reply.problem(401, 'REFRESH_TOKEN_INVALID'));
    final outcomes = await Future.wait([
      for (var i = 0; i < 3; i++) dio.get<Object?>('/api/v1/me').then((_) => 'ok', onError: (Object e) => 'failed'),
    ]);
    expect(outcomes, everyElement('failed'));
    expect(ended, ['REFRESH_TOKEN_INVALID']);
    expect(await tokens.read(), isNull);
  });

  test('offline during refresh keeps the session; a cached read still answers', () async {
    await signIn(1, access: const Duration(seconds: -1));
    cache.values['https://api.test/api/v1/ekubs'] = '{"data":[],"page":{"limit":20}}';
    api
      ..on('POST /api/v1/auth/refresh', (_) => const Reply.offline())
      ..on('GET /api/v1/me', (_) => const Reply(200, {}));
    final cached = await dio.get<Object?>('/api/v1/ekubs');
    expect(cached.extra[fromCacheExtra], isTrue);
    await expectLater(
      dio.get<Object?>('/api/v1/me'),
      throwsA(isA<DioException>().having((e) => ApiProblem.from(e).code, 'code', ApiProblem.offline)),
    );
    expect(ended, isEmpty);
    expect(await tokens.read(), isNotNull, reason: 'offline is not signed out');
    expect(reachability, contains(false));
  });

  test('SESSION_REVOKED ends the session', () async {
    await signIn(1);
    api.on('GET /api/v1/me', (_) => Reply.problem(401, 'SESSION_REVOKED'));
    await expectLater(dio.get<Object?>('/api/v1/me'), throwsA(isA<DioException>()));
    expect(ended, ['SESSION_REVOKED']);
    expect(await tokens.read(), isNull);
  });

  group('step-up', () {
    late List<String> pins;

    setUp(() async {
      await signIn(1);
      pins = [];
      var stepped = false;
      api
        ..on('POST /api/v1/auth/step-up', (r) {
          final pin = (r.body! as Map)['pin'] as String;
          pins.add(pin);
          if (pin != '135790') return Reply.problem(401, 'INVALID_CREDENTIALS');
          stepped = true;
          return const Reply(200, {'stepUpExpiresAt': '2026-12-18T10:05:00Z'});
        })
        ..on('POST /api/v1/payout-accounts', (r) {
          if (!stepped) return Reply.problem(401, 'STEP_UP_REQUIRED');
          return const Reply(201, {'done': true});
        });
    });

    Future<Response<Object?>> addAccount() => dio.post<Object?>(
      '/api/v1/payout-accounts',
      data: {'x': 1},
      options: Options(headers: {'Idempotency-Key': 'key-1'}),
    );

    test('asks once for concurrent requests, then repeats them with the same Idempotency-Key', () async {
      var prompts = 0;
      auth.stepUpPrompt = (verify) async {
        prompts++;
        // A wrong PIN first: the prompt sees the error and the customer tries again.
        await expectLater(verify('000000'), throwsA(isA<DioException>()));
        await verify('135790');
        return true;
      };
      final results = await Future.wait([addAccount(), addAccount()]);
      expect(results.map((r) => r.statusCode), everyElement(201));
      expect(prompts, 1);
      expect(pins, ['000000', '135790']);
      final sent = api.calls('POST', '/api/v1/payout-accounts');
      expect(sent, hasLength(4));
      expect(sent.map((s) => s.header('Idempotency-Key')), everyElement('key-1'));
      expect(ended, isEmpty, reason: 'a wrong step-up PIN does not end the session');
    });

    test('a cancelled prompt fails the request with STEP_UP_REQUIRED', () async {
      auth.stepUpPrompt = (_) async => false;
      await expectLater(
        addAccount(),
        throwsA(isA<DioException>().having((e) => ApiProblem.from(e).code, 'code', 'STEP_UP_REQUIRED')),
      );
      expect(api.calls('POST', '/api/v1/payout-accounts'), hasLength(1));
    });
  });
}
