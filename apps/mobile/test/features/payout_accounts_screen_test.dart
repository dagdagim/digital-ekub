import 'package:digital_ekub/features/profile/payout_accounts_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

void main() {
  const accounts = '/api/v1/users/me/payout-accounts';

  FakeApi api() => FakeApi()
    ..on('GET /api/v1/users/me', (_) => Reply.problem(404, 'NOT_FOUND'))
    ..on('GET $accounts', (_) => const Reply(200, []));

  Future<void> openSheet(WidgetTester tester, FakeApi fake) async {
    await tester.pumpWidget(screen(const PayoutAccountsScreen(), fake));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('accounts.add')));
    await tester.pumpAndSettle();
  }

  testWidgets('CBE Birr with a CBE bank account number explains the mix-up and sends nothing', (tester) async {
    final fake = api();
    await openSheet(tester, fake);

    await tester.tap(find.byKey(const Key('provider.CBE_BIRR')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('accounts.number')), '1000281513536');
    await tester.enterText(find.byKey(const Key('accounts.holder')), 'Abebe Kebede');
    await tester.ensureVisible(find.byKey(const Key('accounts.save')));
    await tester.tap(find.byKey(const Key('accounts.save')));
    await tester.pumpAndSettle();

    expect(find.textContaining('This looks like a CBE bank account number'), findsOneWidget);
    expect(fake.calls('POST', accounts), isEmpty);
  });

  testWidgets('telebirr with a phone number is sent, cleaned, with its provider', (tester) async {
    final fake = api()..on('POST $accounts', (_) => const Reply(201, {}));
    await openSheet(tester, fake);

    expect(find.byKey(const Key('provider.TELEBIRR')), findsOneWidget);
    expect(find.byKey(const Key('provider.BANK:CBE')), findsOneWidget);
    await tester.tap(find.byKey(const Key('provider.TELEBIRR')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('accounts.number')), '0911 234 567');
    await tester.enterText(find.byKey(const Key('accounts.holder')), 'Abebe Kebede');
    await tester.ensureVisible(find.byKey(const Key('accounts.save')));
    await tester.tap(find.byKey(const Key('accounts.save')));
    await tester.pumpAndSettle();

    final sent = fake.calls('POST', accounts).single.body! as Map;
    expect(sent['providerCode'], 'TELEBIRR');
    expect(sent['accountIdentifier'], '0911234567');
    expect(sent['accountHolderName'], 'Abebe Kebede');
    expect(sent['makeDefault'], isTrue);
  });
}
