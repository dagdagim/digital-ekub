import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/discover/ekub_deck.dart';
import 'package:digital_ekub/shared/glyphs.dart';
import 'package:digital_ekub/shared/motion.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

DiscoveryItem item(String id, String name, {bool featured = false, Map<String, Object?>? goal}) =>
    DiscoveryItem.fromJson({
      'id': id,
      'referenceCode': 'EK-$id',
      'name': name,
      'description': 'Traders of $name saving together.',
      'contribution': {'amount': '1000.00', 'currency': 'ETB'},
      'frequency': 'WEEKLY',
      'paymentsPerRound': 1,
      'runByDigitalEkub': false,
      'maxMembers': 10,
      'availableSlots': 4,
      'startDate': '2027-01-10',
      'payoutPerRound': {'amount': '10000.00', 'currency': 'ETB'},
      'organizer': {
        'displayName': 'Almaz',
        'verified': true,
        'groupsCompleted': 3,
        'trust': {
          'score': 96,
          'stars': 5,
          'level': 'EXCELLENT',
          'onTime': 24,
          'late': 0,
          'missed': 0,
          'trustedPayer': true,
        },
      },
      'verificationStatus': 'VERIFIED',
      'minKycLevel': 'L1_BASIC',
      'featured': featured,
      'goal': goal,
    });

Widget deck(List<DiscoveryItem> items, void Function(DiscoveryItem) onOpen, {bool still = false}) => screen(
  Builder(
    builder: (context) => MediaQuery(
      data: MediaQuery.of(context).copyWith(disableAnimations: still),
      child: Scaffold(
        body: ListView(
          children: [EkubDeck(items: items, onOpen: onOpen)],
        ),
      ),
    ),
  ),
  FakeApi(),
);

void main() {
  final three = [
    item('g1', 'Merkato Ekub', featured: true),
    item(
      'g2',
      'Piassa Ekub',
      goal: {
        'name': 'A new bajaj',
        'amount': {'amount': '90000.00', 'currency': 'ETB'},
        'payoutCoversGoal': true,
      },
    ),
    item('g3', 'Bole Ekub'),
  ];

  testWidgets('shows one Ekub at a time, and moves with the arrows and a swipe', (tester) async {
    await tester.pumpWidget(deck(three, (_) {}));
    await tester.pumpAndSettle();
    expect(find.text('1 of 3'), findsOneWidget);
    expect(find.text('Merkato Ekub'), findsOneWidget);
    expect(find.text('Featured'), findsOneWidget);
    expect(find.text('10,000 birr'), findsWidgets);
    expect(find.text('4 of 10 places left'), findsWidgets);
    expect(find.text('Swipe to see other Ekubs'), findsOneWidget);

    await tester.tap(find.byTooltip('Next Ekub'));
    await tester.pumpAndSettle();
    expect(find.text('2 of 3'), findsOneWidget);

    await tester.drag(find.byKey(const Key('deck')), const Offset(-400, 0));
    await tester.pumpAndSettle();
    expect(find.text('3 of 3'), findsOneWidget);
    // At the end, Next does nothing.
    final next = tester.widget<IconButton>(find.widgetWithIcon(IconButton, Icons.arrow_forward));
    expect(next.onPressed, isNull);

    await tester.tap(find.byTooltip('Previous Ekub'));
    await tester.pumpAndSettle();
    expect(find.text('2 of 3'), findsOneWidget);
  });

  testWidgets('a tap opens the card; its button opens the Ekub', (tester) async {
    DiscoveryItem? opened;
    await tester.pumpWidget(deck(three, (g) => opened = g));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deck.open')), findsNothing);
    expect(find.text('Tap to see more'), findsWidgets);

    await tester.tap(find.byKey(const Key('deck.card.g1')));
    await tester.pumpAndSettle();
    expect(find.text('Show less'), findsOneWidget);
    expect(find.text('Traders of Merkato Ekub saving together.'), findsOneWidget);
    expect(find.text('Finished Ekubs: 3'), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('deck.open')));
    await tester.tap(find.byKey(const Key('deck.open')));
    expect(opened?.id, 'g1');

    // Moving to another card closes this one; that card shows its goal when opened.
    await tester.tap(find.byTooltip('Next Ekub'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deck.open')), findsNothing);
    await tester.tap(find.byKey(const Key('deck.card.g2')));
    await tester.pumpAndSettle();
    expect(find.text('Saving for: A new bajaj · 90,000 birr'), findsOneWidget);
  });

  testWidgets('works the same with motion off (Lite mode)', (tester) async {
    await tester.pumpWidget(deck(three, (_) {}, still: true));
    await tester.pump();
    expect(find.text('1 of 3'), findsOneWidget);
    await tester.tap(find.byTooltip('Next Ekub'));
    await tester.pump();
    expect(find.text('2 of 3'), findsOneWidget);
    await tester.tap(find.byKey(const Key('deck.card.g2')));
    await tester.pump();
    expect(find.byKey(const Key('deck.open')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a single Ekub needs no dots or swipe hint', (tester) async {
    await tester.pumpWidget(deck([three.first], (_) {}));
    await tester.pumpAndSettle();
    expect(find.text('1 of 1'), findsOneWidget);
    expect(find.text('Swipe to see other Ekubs'), findsNothing);
  });

  testWidgets('every icon draws, plain and selected', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Wrap(
          children: [
            for (final g in Glyph.values) ...[GlyphIcon(g), GlyphIcon(g, active: true)],
          ],
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.byType(GlyphIcon), findsNWidgets(Glyph.values.length * 2));
  });

  testWidgets('Pressable answers a tap, and sinks only while pressed', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Center(
          child: Pressable(
            onTap: () => taps++,
            child: const SizedBox(width: 120, height: 60, child: Text('Go')),
          ),
        ),
      ),
    );
    final gesture = await tester.startGesture(tester.getCenter(find.text('Go')));
    await tester.pumpAndSettle();
    expect(tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale, lessThan(1));
    await gesture.up();
    await tester.pumpAndSettle();
    expect(tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale, 1);
    expect(taps, 1);
  });
}
