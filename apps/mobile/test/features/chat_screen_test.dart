import 'package:digital_ekub/features/ekubs/chat_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

const _g = '11111111-2222-4333-8444-555555555555';

Map<String, Object?> _text(String id, String body, {bool mine = false, String name = 'Hana T.'}) => {
  'id': id,
  'kind': 'TEXT',
  'mine': mine,
  'author': {'membershipId': mine ? 'm-1' : 'm-2', 'displayName': mine ? 'Me' : name, 'role': 'MEMBER'},
  'body': body,
  'event': null,
  'deleted': false,
  'createdAt': DateTime.now().toUtc().toIso8601String(),
};

Map<String, Object?> _event(String id, Map<String, Object?> event) => {
  'id': id,
  'kind': 'EVENT',
  'mine': false,
  'author': null,
  'body': null,
  'event': event,
  'deleted': false,
  'createdAt': DateTime.now().toUtc().toIso8601String(),
};

Map<String, Object?> _page(List<Object?> messages, {bool canSend = true}) => {
  'messages': messages,
  'hasOlder': false,
  'lastReadId': null,
  'unread': 0,
  'canSend': canSend,
  'serverTime': DateTime.now().toUtc().toIso8601String(),
};

FakeApi _api({List<Object?>? messages, bool canSend = true}) => FakeApi()
  ..on('GET /api/v1/ekubs/$_g', (_) => Reply(200, groupJson()))
  ..on(
    'GET /api/v1/ekubs/$_g/chat',
    (r) => Reply(
      200,
      _page(
        r.options.uri.queryParameters.containsKey('after')
            ? const []
            : messages ??
                  [
                    _text('01', 'Selam everyone'),
                    _event('02', {
                      'type': 'PAYMENT_CONFIRMED',
                      'displayName': 'Hana T.',
                      'roundNumber': 2,
                      'late': false,
                    }),
                    _event('03', {'type': 'ROUND_COMPLETED', 'roundNumber': 2, 'recipient': 'Abebe K.'}),
                  ],
        canSend: canSend,
      ),
    ),
  )
  ..on(
    'POST /api/v1/ekubs/$_g/chat/read',
    (r) => Reply(200, {'lastReadId': (r.body! as Map)['messageId'], 'unread': 0}),
  );

void main() {
  testWidgets('messages, the app\'s event cards and the safety note', (tester) async {
    final api = _api();
    await tester.pumpWidget(screen(const ChatScreen(groupId: _g), api));
    await tester.pumpAndSettle();
    expect(find.text('Selam everyone'), findsOneWidget);
    expect(find.text('Hana T. paid for round 2'), findsOneWidget);
    expect(find.text('Abebe K. receives the pot of round 2'), findsOneWidget);
    expect(find.byKey(const Key('chat.safety')), findsOneWidget);
    // Opening the chat marks the newest message read.
    expect(api.calls('POST', '/api/v1/ekubs/$_g/chat/read').single.body, {'messageId': '03'});
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('sending shows the message at once, with one id for retries', (tester) async {
    final api = _api(messages: const []);
    var fail = true;
    api.on('POST /api/v1/ekubs/$_g/chat', (r) {
      if (fail) return const Reply.offline();
      final b = r.body! as Map;
      return Reply(201, _text('09', b['body'] as String, mine: true));
    });
    await tester.pumpWidget(screen(const ChatScreen(groupId: _g), api));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('chat.input')), 'I paid by Telebirr');
    await tester.pump();
    await tester.tap(find.byKey(const Key('chat.send')));
    await tester.pumpAndSettle();
    expect(find.text('I paid by Telebirr'), findsOneWidget);
    expect(find.text('Not sent. Tap to try again.'), findsOneWidget);

    fail = false;
    await tester.tap(find.text('Not sent. Tap to try again.'));
    await tester.pumpAndSettle();
    final sends = api.calls('POST', '/api/v1/ekubs/$_g/chat');
    expect(sends, hasLength(2));
    expect((sends[0].body! as Map)['clientId'], (sends[1].body! as Map)['clientId']);
    expect(find.text('I paid by Telebirr'), findsOneWidget);
    expect(find.text('Not sent. Tap to try again.'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('a closed Ekub\'s chat can be read but not written in', (tester) async {
    await tester.pumpWidget(screen(const ChatScreen(groupId: _g), _api(canSend: false)));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('chat.input')), findsNothing);
    expect(find.text('This chat is read-only now.'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
