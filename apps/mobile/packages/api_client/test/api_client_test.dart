import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart';
import 'package:test/test.dart';

import '../tool/generate.dart';
import '../tool/generator.dart';

/// Answers every request with [body] and remembers the request.
class _Recorder implements HttpClientAdapter {
  _Recorder(this.status, this.body);

  final int status;
  final Object? body;
  RequestOptions? last;
  Object? sent;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    last = options;
    sent = options.data;
    final bytes = body == null ? <int>[] : utf8.encode(jsonEncode(body));
    return ResponseBody.fromBytes(
      bytes,
      status,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

(EkubApi, _Recorder) _api(int status, Object? body) {
  final rec = _Recorder(status, body);
  final dio = Dio(BaseOptions(baseUrl: 'https://api.test'))..httpClientAdapter = rec;
  return (EkubApi(dio), rec);
}

void main() {
  group('generated client', () {
    test('is up to date with the API contract', () {
      final files = generate(readContract());
      for (final e in files.entries) {
        final current = File(e.key).readAsStringSync().replaceAll('\r\n', '\n');
        expect(current, e.value, reason: '${e.key} is stale: run `dart run tool/generate.dart`');
      }
    });

    test('holds only customer operations', () {
      final apis = File('lib/src/apis.g.dart').readAsStringSync();
      expect(apis, isNot(contains("'/api/v1/admin/")));
      expect(apis, isNot(contains("'/api/v1/dev/")));
      expect(apis, isNot(contains('/webhooks')));
      expect(includePath('/api/v1/admin/users'), isFalse);
      expect(includePath('/api/v1/ekubs'), isTrue);
    });
  });

  group('models', () {
    test('read required, nullable and nested fields', () {
      final p = PayoutAccountResponse.fromJson({
        'id': 'a1',
        'providerCode': 'TELEBIRR',
        'accountIdentifierMasked': '+2519****21',
        'accountHolderName': 'Abebe Kebede',
        'nameMatchStatus': 'MATCHED',
        'status': 'ACTIVE',
        'cooldownUntil': null,
        'isDefault': true,
        'createdAt': '2026-12-18T07:00:00.000Z',
      });
      expect(p.cooldownUntil, isNull);
      expect(p.createdAt, DateTime.utc(2026, 12, 18, 7));
      expect(p.isDefault, isTrue);
    });

    test('keep an enum value the app does not know yet', () {
      final n = NotificationView.fromJson({
        'id': 'n1',
        'category': 'SOMETHING_NEW',
        'templateKey': 'k',
        'title': 't',
        'body': 'b',
        'createdAt': '2026-12-18T07:00:00Z',
        'readAt': null,
      });
      expect(n.category, 'SOMETHING_NEW');
    });

    test('leave absent optional fields out of request bodies', () {
      final body = const LoginDto(
        phone: '+251911234567',
        pin: '482915',
        device: DeviceDto(installationId: 'i1', platform: 'ANDROID'),
      ).toJson();
      expect(body, {
        'phone': '+251911234567',
        'pin': '482915',
        'device': {'installationId': 'i1', 'platform': 'ANDROID'},
      });
    });

    test('fail loudly on a contract mismatch', () {
      expect(() => asJsonMap([1, 2]), throwsFormatException);
    });
  });

  group('operations', () {
    test('send path, query, headers and body, and mark the call for interceptors', () async {
      final (api, rec) = _api(202, {
        'paymentId': 'p1',
        'status': 'PENDING',
        'expiresAt': '2026-12-18T08:00:00Z',
      });
      final started = await api.contributions.pay(
        id: 'c/1',
        idempotencyKey: 'key-1',
        body: const PayContributionDto(providerCode: 'SANDBOX'),
      );
      expect(started.paymentId, 'p1');
      final r = rec.last!;
      expect(r.method, 'POST');
      expect(r.uri.path, '/api/v1/contributions/c%2F1/pay');
      expect(r.headers['Idempotency-Key'], 'key-1');
      expect(rec.sent, {'providerCode': 'SANDBOX'});
      expect(r.extra[ApiExtra.operationId], 'Contributions_pay');
      expect(r.extra[ApiExtra.idempotent], isTrue);
    });

    test('drop absent query parameters and parse pages', () async {
      final (api, rec) = _api(200, {
        'data': <Object>[],
        'page': {'nextCursor': null, 'limit': 20},
      });
      final page = await api.contributions.list(limit: 20);
      expect(rec.last!.uri.queryParameters, {'limit': '20'});
      expect(page.data, isEmpty);
    });

    test('tell a new-device challenge from a signed-in answer', () async {
      final (api, _) = _api(202, {
        'challengeId': 'ch1',
        'expiresAt': '2026-12-18T08:05:00Z',
        'resendAvailableAt': '2026-12-18T08:01:00Z',
        'reason': 'NEW_DEVICE',
      });
      final r = await api.auth.login(
        body: const LoginDto(
          phone: '+251911234567',
          pin: '482915',
          device: DeviceDto(installationId: 'i1', platform: 'ANDROID'),
        ),
      );
      expect(r.status, 202);
      expect(r.authResponse, isNull);
      expect(r.loginChallengeResponse!.challengeId, 'ch1');
    });

    test('mark step-up operations', () async {
      final (api, rec) = _api(204, null);
      await api.auth.sessionRevoke(id: 's1');
      expect(rec.last!.extra[ApiExtra.stepUp], isTrue);
    });
  });
}
