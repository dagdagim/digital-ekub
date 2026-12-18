// Runs the app's real HTTP stack (generated client, auth interceptor, read cache, command keys)
// against a running API with the development SMS sink. Skipped unless EKUB_LIVE_API is set:
//
//   $env:EKUB_LIVE_API='http://localhost:3000'; flutter test test/live
//
// It registers a throwaway phone number with a random PIN and prints no secrets.
@Tags(['live'])
library;

import 'dart:io';
import 'dart:math';

import 'package:api_client/api_client.dart';
import 'package:digital_ekub/core/auth/device.dart';
import 'package:digital_ekub/core/auth/tokens.dart';
import 'package:digital_ekub/core/net/auth_interceptor.dart';
import 'package:digital_ekub/core/net/commands.dart';
import 'package:digital_ekub/core/net/problem.dart';
import 'package:digital_ekub/core/net/read_cache.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

final base = Platform.environment['EKUB_LIVE_API'];
final random = Random.secure();

String randomPin() {
  for (;;) {
    final p = '${100000 + random.nextInt(900000)}';
    if (!RegExp(r'(\d)\1').hasMatch(p) && !'0123456789 9876543210'.contains(p.substring(0, 3))) return p;
  }
}

class Stack {
  Stack(String baseUrl) {
    Dio make() => Dio(BaseOptions(baseUrl: baseUrl, validateStatus: (s) => s != null && s < 300));
    auth = AuthInterceptor(tokens: tokens, refreshClient: make(), onSessionEnded: ended.add);
    dio = make()..interceptors.addAll([auth, ReadCacheInterceptor(store: MemoryCacheStore(), onReachability: (_) {})]);
    auth.client = dio;
    api = EkubApi(dio);
  }

  final secrets = MemorySecretStore();
  late final tokens = TokenStore(secrets);
  final ended = <String>[];
  late final AuthInterceptor auth;
  late final Dio dio;
  late final EkubApi api;
}

void main() {
  final phone = '+2519${10000000 + random.nextInt(89999999)}';
  final pin = randomPin();
  final device = DeviceIdentity(installationId: newUuid(), platform: 'ANDROID', appVersion: '0.1.0-live');

  Future<String> smsCode(String? previous) async {
    final sink = Dio(BaseOptions(baseUrl: base!));
    for (var i = 0; i < 30; i++) {
      final res = await sink.get<Map<String, dynamic>>('/api/v1/dev/sms-sink', queryParameters: {'phone': phone});
      final items = (res.data?['data'] as List?) ?? const [];
      for (final m in items) {
        final code = RegExp(r'\b(\d{6})\b').firstMatch('${(m as Map)['body']}')?.group(1);
        if (code != null) {
          if (code != previous) return code;
          break;
        }
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    throw StateError('no SMS code arrived (is the worker running?)');
  }

  test(
    'register, read, refresh, step-up, commands and sign-out against the live API',
    () async {
      final s = Stack(base!);

      // Register: phone → SMS code → PIN.
      final challenge = await s.api.auth.register(
        body: RegisterDto(phone: phone, locale: 'en', device: device.toDto()),
      );
      final code = await smsCode(null);
      final cont = await s.api.auth.verifyOtp(
        body: VerifyOtpDto(challengeId: challenge.challengeId, code: code),
      );
      expect(cont.purpose, 'REGISTRATION');
      final auth = await s.api.auth.completeRegistration(
        body: CompleteRegistrationDto(
          continuationToken: cont.continuationToken,
          pin: pin,
          acceptedTermsVersion: '2026-12-01',
          acceptedPrivacyVersion: '2026-12-01',
        ),
      );
      await s.tokens.save(Tokens.fromResponse(auth.tokens));

      // Authenticated reads through the interceptor.
      final me = await s.api.users.me();
      expect(me.phoneMasked, isNot(contains(phone.substring(5, 10))), reason: 'the API masks the phone');
      expect((await s.api.ekubs.list()).data, isEmpty);
      expect((await s.api.contributions.list()).data, isEmpty);

      // An expired access token is refreshed (rotated) before the request.
      final before = (await s.tokens.read())!;
      await s.tokens.save(
        Tokens(
          access: before.access,
          accessExpiresAt: DateTime.now().subtract(const Duration(minutes: 1)),
          refresh: before.refresh,
          refreshExpiresAt: before.refreshExpiresAt,
        ),
      );
      await s.api.users.me();
      final rotated = (await s.tokens.read())!;
      expect(rotated.refresh, isNot(before.refresh));
      expect(s.ended, isEmpty);

      // A second sign-in from the same (now trusted) device: no SMS code needed.
      final second = await Stack(base!).api.auth.login(
        body: LoginDto(phone: phone, pin: pin, device: device.toDto()),
      );
      expect(second.status, 200);

      // Ending the other session needs the PIN again: the interceptor asks once and repeats.
      var prompts = 0;
      s.auth.stepUpPrompt = (verify) async {
        prompts++;
        await verify(pin);
        return true;
      };
      final sessions = await s.api.auth.sessionsList();
      final other = sessions.firstWhere((x) => !x.current);
      await s.api.auth.sessionRevoke(id: other.id);
      expect(prompts, 1);
      expect((await s.api.auth.sessionsList()).where((x) => x.id == other.id), isEmpty);

      // A command refused by the API releases its key; the problem comes back typed.
      final commands = Commands(CommandKeys(s.secrets));
      await expectLater(
        commands.run('Contributions_pay', {'id': 'missing'}, (key) {
          return s.api.contributions.pay(
            id: '00000000-0000-4000-8000-000000000000',
            body: const PayContributionDto(providerCode: 'TELEBIRR'),
            idempotencyKey: key,
          );
        }),
        throwsA(isA<ApiProblem>().having((p) => p.status, 'status', anyOf(404, 403, 422))),
      );

      // Sign out: the session's tokens stop working and the interceptor ends it locally.
      await s.api.auth.logout();
      await expectLater(s.api.users.me(), throwsA(isA<DioException>()));
      expect(await s.tokens.read(), isNull);
      expect(s.ended, isNotEmpty);
    },
    skip: base == null ? 'set EKUB_LIVE_API to run against a local API' : false,
    timeout: const Timeout(Duration(minutes: 2)),
  );
}
