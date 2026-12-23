import 'package:digital_ekub/core/net/read_cache.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';

void main() {
  late FakeApi api;
  late MemoryCacheStore cache;
  late List<bool> reachable;
  late Dio dio;

  setUp(() {
    api = FakeApi();
    cache = MemoryCacheStore();
    reachable = [];
    dio = Dio(BaseOptions(baseUrl: 'https://api.test'))
      ..httpClientAdapter = api
      ..interceptors.add(ReadCacheInterceptor(store: cache, onReachability: reachable.add));
  });

  test('a GET answer is kept and served when the API cannot be reached', () async {
    var online = true;
    api.on(
      'GET /api/v1/ekubs',
      (_) => online
          ? const Reply(200, {
              'data': [1],
            })
          : const Reply.offline(),
    );
    expect((await dio.get<Object?>('/api/v1/ekubs')).data, {
      'data': [1],
    });
    online = false;
    final r = await dio.get<Object?>('/api/v1/ekubs');
    expect(r.data, {
      'data': [1],
    });
    expect(r.extra[fromCacheExtra], isTrue);
    expect(reachable, [true, false]);
  });

  test('a relative\'s answers are kept apart from the customer\'s own', () async {
    var online = true;
    api.on(
      'GET /api/v1/ekubs',
      (r) => !online ? const Reply.offline() : Reply(200, {'for': r.header('X-On-Behalf-Of') ?? 'me'}),
    );
    final relative = Options(headers: {'X-On-Behalf-Of': '3f0c2a5e-8d1b-4c7a-9e2f-1a2b3c4d5e6f'});
    await dio.get<Object?>('/api/v1/ekubs');
    await dio.get<Object?>('/api/v1/ekubs', options: relative);
    online = false;
    expect((await dio.get<Object?>('/api/v1/ekubs')).data, {'for': 'me'});
    expect((await dio.get<Object?>('/api/v1/ekubs', options: relative)).data, {
      'for': '3f0c2a5e-8d1b-4c7a-9e2f-1a2b3c4d5e6f',
    });
  });

  test('errors from the API are not hidden by the cache', () async {
    cache.values['https://api.test/api/v1/ekubs'] = '{"data":[1]}';
    api.on('GET /api/v1/ekubs', (_) => Reply.problem(403, 'FORBIDDEN'));
    await expectLater(dio.get<Object?>('/api/v1/ekubs'), throwsA(isA<DioException>()));
    expect(reachable, [true]);
  });

  test('commands are never cached or answered from the cache', () async {
    api.on('POST /api/v1/contributions/o1/pay', (_) => const Reply(201, {'paymentId': 'p'}));
    await dio.post<Object?>('/api/v1/contributions/o1/pay');
    expect(cache.values, isEmpty);
    api.on('POST /api/v1/contributions/o1/pay', (_) => const Reply.offline());
    await expectLater(dio.post<Object?>('/api/v1/contributions/o1/pay'), throwsA(isA<DioException>()));
  });

  test('without a kept copy an offline read fails', () async {
    api.on('GET /api/v1/me', (_) => const Reply.offline());
    await expectLater(dio.get<Object?>('/api/v1/me'), throwsA(isA<DioException>()));
  });

  group('Lite mode', () {
    late bool lite;
    late DateTime clock;

    setUp(() {
      lite = true;
      clock = DateTime(2026, 12, 24, 9);
      dio = Dio(BaseOptions(baseUrl: 'https://api.test'))
        ..httpClientAdapter = api
        ..interceptors.add(
          ReadCacheInterceptor(
            store: cache,
            onReachability: reachable.add,
            isLite: () => lite,
            liteReuseFor: const Duration(seconds: 60),
            now: () => clock,
          ),
        );
      api.on(
        'GET /api/v1/ekubs',
        (_) => const Reply(200, {
          'data': [1],
        }),
      );
    });

    test('reuses data loaded within a minute instead of fetching it again', () async {
      await dio.get<Object?>('/api/v1/ekubs');
      clock = clock.add(const Duration(seconds: 59));
      expect((await dio.get<Object?>('/api/v1/ekubs')).data, {
        'data': [1],
      });
      expect(api.calls('GET', '/api/v1/ekubs'), hasLength(1));

      clock = clock.add(const Duration(seconds: 2)); // now older than a minute
      await dio.get<Object?>('/api/v1/ekubs');
      expect(api.calls('GET', '/api/v1/ekubs'), hasLength(2));
    });

    test('asks the API for lighter answers with Save-Data', () async {
      await dio.get<Object?>('/api/v1/ekubs');
      expect(api.calls('GET', '/api/v1/ekubs').single.options.headers['Save-Data'], 'on');
      lite = false;
      clock = clock.add(const Duration(seconds: 1));
      await dio.get<Object?>('/api/v1/ekubs');
      expect(api.calls('GET', '/api/v1/ekubs').last.options.headers.containsKey('Save-Data'), isFalse);
    });

    test('full mode always fetches, and copies kept before the update still work offline', () async {
      lite = false;
      await dio.get<Object?>('/api/v1/ekubs');
      await dio.get<Object?>('/api/v1/ekubs');
      expect(api.calls('GET', '/api/v1/ekubs'), hasLength(2));

      cache.values['https://api.test/api/v1/me'] = '{"id":"u1"}'; // old format: the body alone
      api.on('GET /api/v1/me', (_) => const Reply.offline());
      lite = true;
      final r = await dio.get<Object?>('/api/v1/me'); // no age: not reused, but served offline
      expect(r.data, {'id': 'u1'});
      expect(r.extra[fromCacheExtra], isTrue);
    });
  });
}
