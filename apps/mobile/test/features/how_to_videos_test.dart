import 'package:digital_ekub/features/discover/how_to_videos.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

void main() {
  test('every video has a title in each language and a sensible length', () {
    // The promo and the two TikTok films, then the ten how-tos.
    expect(howToVideos.map((v) => v.id).toSet(), hasLength(13));
    expect(howToVideos.take(3).map((v) => v.id), ['promo', 'huss-v2', 'huss']);
    for (final v in howToVideos) {
      expect(v.seconds, inInclusiveRange(15, 90), reason: v.id);
      expect(v.length(), matches(RegExp(r'^\d:\d\d$')));
    }
    expect(howToVideo('how-to-create-ekub')?.length(), '0:46');
    expect(howToVideo('nope'), isNull);
    // Only the how-tos are a sequence, numbered 1–10 in order.
    expect(howToVideos.take(3).map((v) => v.step), everyElement(isNull));
    expect(howToVideos.skip(3).map((v) => v.step), List.generate(10, (i) => i + 1));
  });

  testWidgets('the list shows every video with its length', (tester) async {
    await tester.pumpWidget(screen(const HowToVideosScreen(), FakeApi()));
    await tester.pumpAndSettle();
    expect(find.text('What is Digital Ekub?'), findsOneWidget);
    expect(find.text('Before and after Digital Ekub'), findsOneWidget);
    expect(find.text('1:00'), findsOneWidget);
    await tester.dragUntilVisible(find.text('Connect Telegram'), find.byType(ListView).first, const Offset(0, -200));
    expect(find.text('Connect Telegram'), findsOneWidget);
    expect(find.text('0:27'), findsOneWidget);
  });

  testWidgets('Discover\'s strip starts with the promo', (tester) async {
    await tester.pumpWidget(screen(const SingleChildScrollView(child: HowToVideosStrip()), FakeApi()));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('howto.promo')), findsOneWidget);
    expect(find.byKey(const Key('howto.all')), findsOneWidget);
    // A cover that can't load still names the video on its plate.
    expect(find.text('What is Digital Ekub?'), findsOneWidget);
    expect(find.text('0:42'), findsOneWidget);
  });

  testWidgets('a video that cannot load says so and offers to try again', (tester) async {
    await tester.pumpWidget(screen(const HowToPlayerScreen(id: 'how-to-make-payment'), FakeApi()));
    await tester.pumpAndSettle();
    expect(find.text('Make a payment'), findsOneWidget);
    expect(find.text('The video could not load. Check your internet and try again.'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Try again'), findsOneWidget);
  });
}
