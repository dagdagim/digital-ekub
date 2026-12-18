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
}
