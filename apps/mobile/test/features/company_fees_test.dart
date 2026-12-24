import 'package:api_client/api_client.dart';
import 'package:digital_ekub/features/discover/discover_screen.dart' show RulesPanel;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/group.dart';
import '../support/harness.dart';

Map<String, Object?> _money(String a) => {'amount': a, 'currency': 'ETB'};

void main() {
  testWidgets('a company-run Ekub shows every charge before joining', (tester) async {
    final rules =
        (groupJson(
              rules: {
                'payoutAllocationMethod': 'RANDOM_DRAW',
                'contributionCollector': 'COMPANY',
                'platformFees': {
                  'payoutServiceFee': {
                    'label': '2% (min 10.00 ETB)',
                    'disclosure': {'en': '2% of each payout', 'am': 'ከእያንዳንዱ ክፍያ 2%'},
                    'exampleAmount': _money('200.00'),
                  },
                  'guaranteeFund': null,
                  'lateFeeShare': null,
                  'example': {'pot': _money('10000.00'), 'youReceive': _money('9800.00')},
                },
              },
            )['rules'])!
            as Map<String, Object?>;
    await tester.pumpWidget(
      screen(Scaffold(body: SingleChildScrollView(child: RulesPanel(RulesResponse.fromJson(rules)))), FakeApi()),
    );
    await tester.pumpAndSettle();
    expect(find.text('What Digital Ekub charges'), findsOneWidget);
    expect(find.text('2% of each payout · 200 birr on one full round'), findsOneWidget);
    expect(find.textContaining('receives 9,800 birr'), findsOneWidget);
    expect(find.textContaining('Run by Digital Ekub'), findsOneWidget);
    expect(find.text('Drawn at random, in the open'), findsOneWidget);
  });

  testWidgets('an organizer-run Ekub has no charges section', (tester) async {
    final rules = groupJson()['rules']! as Map<String, Object?>;
    await tester.pumpWidget(
      screen(Scaffold(body: SingleChildScrollView(child: RulesPanel(RulesResponse.fromJson(rules)))), FakeApi()),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('rules.fees')), findsNothing);
  });
}
