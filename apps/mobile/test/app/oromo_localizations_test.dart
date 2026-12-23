import 'package:digital_ekub/app/oromo_localizations.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('the app runs in Afaan Oromo, dialogs and text fields included', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('om'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: [
          AppLocalizations.delegate,
          ...GlobalMaterialLocalizations.delegates,
          ...oromoFallbackDelegates,
        ],
        home: Builder(
          builder: (context) => Scaffold(
            body: Column(
              children: [
                Text(AppLocalizations.of(context).signIn),
                const TextField(),
                TextButton(
                  onPressed: () => showDialog<void>(
                    context: context,
                    builder: (context) => AlertDialog(
                      actions: [
                        TextButton(onPressed: () {}, child: Text(MaterialLocalizations.of(context).okButtonLabel)),
                      ],
                    ),
                  ),
                  child: const Text('open'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    expect(find.text('Seeni'), findsOneWidget);
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('Tole'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
