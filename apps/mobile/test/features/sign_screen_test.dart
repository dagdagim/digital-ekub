import 'dart:typed_data';

import 'package:digital_ekub/features/ekubs/sign_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

const _id = '11111111-2222-4333-8444-555555555555';
const _now = '2026-12-23T10:00:00.000Z';

/// The storage bucket: takes the PNG and remembers its first bytes.
class _Bucket implements HttpClientAdapter {
  final List<List<int>> puts = [];

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? body, Future<void>? cancel) async {
    puts.add(await body!.fold<List<int>>([], (a, b) => a..addAll(b)));
    return ResponseBody.fromString('', 200);
  }

  @override
  void close({bool force = false}) {}
}

FakeApi _api() => FakeApi()
  ..on(
    'POST /api/v1/files/upload-intents',
    (_) => const Reply(201, {
      'fileId': 'sig-file',
      'uploadUrl': 'https://bucket.test/q/sig-file',
      'uploadHeaders': {'content-type': 'image/png'},
      'expiresAt': _now,
    }),
  )
  ..on(
    'POST /api/v1/files/sig-file/finalize',
    (_) => const Reply(200, {
      'id': 'sig-file',
      'purpose': 'SIGNATURE',
      'contentType': 'image/png',
      'sizeBytes': 900,
      'scanStatus': 'CLEAN',
      'createdAt': _now,
    }),
  )
  ..on(
    'POST /api/v1/ekubs/$_id/members/me/signature-code',
    (_) => const Reply(200, {'challengeId': 'ch-1', 'expiresAt': _now, 'resendAvailableAt': _now}),
  )
  ..on(
    'POST /api/v1/ekubs/$_id/members/me/sign',
    (_) => const Reply(200, {
      'id': 'sig-1',
      'membershipId': 'm-1',
      'signerName': 'Abebe Kebede',
      'agreementHash': 'hash-1',
      'signedAt': _now,
      'otpVerifiedAt': _now,
      'provider': 'INTERNAL',
      'documentReady': false,
    }),
  );

Widget _screen(FakeApi api, _Bucket bucket) => screen(
  SignScreen(
    groupId: _id,
    name: 'Merkato Traders',
    agreementHash: 'hash-1',
    storage: Dio()..httpClientAdapter = bucket,
  ),
  api,
);

Future<void> _draw(WidgetTester tester) async {
  final pad = tester.getCenter(find.byKey(const Key('sign.pad')));
  final g = await tester.startGesture(pad - const Offset(80, 0));
  for (var i = 1; i <= 8; i++) {
    await g.moveBy(Offset(20, i.isEven ? 12 : -12));
    await tester.pump();
  }
  await g.up();
  await tester.pump();
}

void main() {
  testWidgets('a tap is not a signature; a drawn one can be cleared', (tester) async {
    await tester.pumpWidget(_screen(_api(), _Bucket()));
    await tester.pumpAndSettle();
    FilledButton send() => tester.widget<FilledButton>(find.byKey(const Key('sign.sendCode')));
    expect(send().onPressed, isNull);

    await tester.tap(find.byKey(const Key('sign.pad')));
    await tester.pump();
    expect(send().onPressed, isNull);

    await _draw(tester);
    expect(send().onPressed, isNotNull);

    await tester.tap(find.byKey(const Key('sign.clear')));
    await tester.pump();
    expect(send().onPressed, isNull);
  });

  testWidgets('signs with the drawn PNG and the SMS code', (tester) async {
    final api = _api();
    final bucket = _Bucket();
    await tester.pumpWidget(_screen(api, bucket));
    await tester.pumpAndSettle();
    await _draw(tester);

    await tester.runAsync(() async {
      await tester.tap(find.byKey(const Key('sign.sendCode')));
      // Turning the drawing into a PNG runs on the engine, outside the fake clock.
      // Up to 20 s: on a busy machine the encoding alone can take several seconds.
      for (var i = 0; i < 1000 && api.calls('POST', '/api/v1/ekubs/$_id/members/me/signature-code').isEmpty; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 20));
      }
    });
    await tester.pumpAndSettle();

    expect(bucket.puts.single.take(4), [0x89, 0x50, 0x4e, 0x47]); // a PNG
    final intent = api.calls('POST', '/api/v1/files/upload-intents').single.body! as Map;
    expect(intent['purpose'], 'SIGNATURE');
    expect(intent['contentType'], 'image/png');

    expect(find.byKey(const Key('sign.code')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('sign.code')), '123456');
    await tester.pump();
    await tester.tap(find.byKey(const Key('sign.submit')));
    await tester.pumpAndSettle();

    final sign = api.calls('POST', '/api/v1/ekubs/$_id/members/me/sign').single;
    expect(sign.body, {
      'agreementHash': 'hash-1',
      'signatureFileId': 'sig-file',
      'challengeId': 'ch-1',
      'code': '123456',
    });
    expect(sign.header('Idempotency-Key'), isNotNull);
  });
}
