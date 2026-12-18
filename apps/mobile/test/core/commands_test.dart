import 'package:digital_ekub/core/net/commands.dart';
import 'package:digital_ekub/core/net/problem.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late MemorySecretStore store;
  late DateTime now;

  setUp(() {
    store = MemorySecretStore();
    now = DateTime.utc(2026, 12, 18, 9);
  });

  Commands commands() => Commands(CommandKeys(store, now: () => now));

  DioException answered(int status, String code) {
    final o = RequestOptions(path: '/x');
    return DioException(
      requestOptions: o,
      response: Response<Object?>(requestOptions: o, statusCode: status, data: {'code': code}),
      type: DioExceptionType.badResponse,
    );
  }

  DioException offline() => DioException.connectionError(
    requestOptions: RequestOptions(path: '/x'),
    reason: 'down',
  );

  Future<String?> attempt(Commands c, Object input, {Object? fail}) async {
    String? used;
    try {
      await c.run('Contributions_pay', input, (key) async {
        used = key;
        if (fail != null) throw fail;
        return 'ok';
      });
    } on ApiProblem {
      // expected for failures
    }
    return used;
  }

  test('a lost answer keeps the key, also across an app restart', () async {
    final first = await attempt(commands(), {'id': 'o1'}, fail: offline());
    final again = await attempt(commands(), {'id': 'o1'}, fail: offline());
    final success = await attempt(commands(), {'id': 'o1'});
    final next = await attempt(commands(), {'id': 'o1'});
    expect(again, first);
    expect(success, first);
    expect(next, isNot(first), reason: 'after success the same input is a new command');
  });

  test('5xx and REQUEST_IN_PROGRESS keep the key; a 4xx refusal releases it', () async {
    final k1 = await attempt(commands(), {'id': 'o1'}, fail: answered(503, 'SERVICE_UNAVAILABLE'));
    expect(await attempt(commands(), {'id': 'o1'}, fail: answered(409, 'REQUEST_IN_PROGRESS')), k1);
    expect(await attempt(commands(), {'id': 'o1'}, fail: answered(409, 'OBLIGATION_ALREADY_SETTLED')), k1);
    expect(await attempt(commands(), {'id': 'o1'}), isNot(k1));
  });

  test('a different input is a different command; key order does not matter', () async {
    final a = await attempt(commands(), {
      'id': 'o1',
      'body': {'a': 1, 'b': 2},
    }, fail: offline());
    final b = await attempt(commands(), {
      'body': {'b': 2, 'a': 1},
      'id': 'o1',
    }, fail: offline());
    final c = await attempt(commands(), {'id': 'o2'}, fail: offline());
    expect(b, a);
    expect(c, isNot(a));
  });

  test('a pending key expires with the API idempotency window', () async {
    final first = await attempt(commands(), {'id': 'o1'}, fail: offline());
    now = now.add(CommandKeys.ttl + const Duration(minutes: 1));
    expect(await attempt(commands(), {'id': 'o1'}), isNot(first));
  });

  test('failures surface as ApiProblem', () async {
    await expectLater(
      commands().run('X', null, (_) async => throw answered(422, 'VALIDATION_FAILED')),
      throwsA(
        isA<ApiProblem>().having((p) => p.code, 'code', 'VALIDATION_FAILED').having((p) => p.status, 'status', 422),
      ),
    );
    await expectLater(
      commands().run('X', null, (_) async => throw offline()),
      throwsA(isA<ApiProblem>().having((p) => p.isTransport, 'isTransport', true)),
    );
  });

  test('canonicalJson sorts nested keys', () {
    expect(
      canonicalJson({
        'b': [
          {'d': 1, 'c': 2},
        ],
        'a': null,
      }),
      '{"a":null,"b":[{"c":2,"d":1}]}',
    );
  });
}
