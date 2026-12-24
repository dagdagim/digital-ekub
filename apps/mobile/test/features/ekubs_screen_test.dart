import 'dart:async';

import 'package:digital_ekub/features/ekubs/ekubs_screen.dart';
import 'package:digital_ekub/shared/brand.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

void main() {
  testWidgets('loading, then the list', (tester) async {
    final api = meApi();
    final answer = Completer<Reply>();
    api.on('GET /api/v1/ekubs', (_) => answer.future);
    await tester.pumpWidget(screen(const EkubsScreen(), api));
    await tester.pump();
    expect(find.byType(BrandLoader), findsOneWidget);

    answer.complete(Reply(200, page([ekubJson('g1', 'Merkato Ekub'), ekubJson('g2', 'Office Ekub')])));
    await tester.pumpAndSettle();
    expect(find.byType(BrandLoader), findsNothing);
    expect(find.text('Merkato Ekub'), findsOneWidget);
    expect(find.text('Office Ekub'), findsOneWidget);
    expect(find.text('1,000 birr'), findsNWidgets(2));
    expect(find.text('Active'), findsNWidgets(2));
    expect(find.text('7 of 10 members'), findsNWidgets(2));
  });

  testWidgets('empty', (tester) async {
    final api = meApi()..on('GET /api/v1/ekubs', (_) => Reply(200, page([])));
    await tester.pumpWidget(screen(const EkubsScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('No Ekubs yet'), findsOneWidget);
  });

  testWidgets('error with retry', (tester) async {
    var fail = true;
    final api = meApi()
      ..on(
        'GET /api/v1/ekubs',
        (_) => fail ? Reply.problem(503, 'SERVICE_UNAVAILABLE') : Reply(200, page([ekubJson('g1', 'Merkato Ekub')])),
      );
    await tester.pumpWidget(screen(const EkubsScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('Digital Ekub is busy. Try again in a moment.'), findsOneWidget);

    fail = false;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Merkato Ekub'), findsOneWidget);
  });

  testWidgets('offline: the saved list and the offline banner', (tester) async {
    var online = true;
    final api = meApi()
      ..on(
        'GET /api/v1/ekubs',
        (_) => online ? Reply(200, page([ekubJson('g1', 'Merkato Ekub')])) : const Reply.offline(),
      );
    await tester.pumpWidget(screen(const EkubsScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text("You're offline. Showing saved information."), findsNothing);

    online = false;
    await tester.drag(find.text('Merkato Ekub'), const Offset(0, 300));
    await tester.pumpAndSettle();
    expect(find.text('Merkato Ekub'), findsOneWidget);
    expect(find.text("You're offline. Showing saved information."), findsOneWidget);
  });
}

/// The list also asks who you are, to offer Create only to someone who can organise.
FakeApi meApi() => FakeApi()..on('GET /api/v1/users/me', (_) => Reply.problem(404, 'NOT_FOUND'));
