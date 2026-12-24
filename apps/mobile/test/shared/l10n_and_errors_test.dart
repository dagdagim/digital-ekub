import 'dart:convert';
import 'dart:io';

import 'package:api_client/api_client.dart';
import 'package:digital_ekub/core/net/problem.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:digital_ekub/l10n/app_localizations_am.dart';
import 'package:digital_ekub/l10n/app_localizations_en.dart';
import 'package:digital_ekub/l10n/app_localizations_om.dart';
import 'package:digital_ekub/shared/errors.dart';
import 'package:digital_ekub/shared/format.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> arb(String locale) =>
    jsonDecode(File('lib/l10n/app_$locale.arb').readAsStringSync()) as Map<String, dynamic>;

void main() {
  test('Amharic and Afaan Oromo have every English message (and no extras)', () {
    Set<String> keys(Map<String, dynamic> m) => m.keys.where((k) => !k.startsWith('@')).toSet();
    expect(keys(arb('am')), keys(arb('en')));
    expect(keys(arb('om')), keys(arb('en')));
  });

  test('Afaan Oromo keeps every placeholder of the English message', () {
    final en = arb('en');
    final om = arb('om');
    Set<String> names(String s) => RegExp(r'\{(\w+)[,}]').allMatches(s).map((m) => m[1]!).toSet();
    for (final key in en.keys.where((k) => !k.startsWith('@'))) {
      expect(names(om[key] as String), names(en[key] as String), reason: key);
    }
    expect(AppLocalizationsOm().membersCount(1), 'miseensa 1');
    expect(AppLocalizationsOm().membersCount(12), 'miseensota 12');
  });

  test('dates in Afaan Oromo use Oromo month names', () {
    final t = DateTime(2026, 4, 9, 14, 5);
    expect(formatDate(t, 'om'), '9 Ebla 2026');
    expect(formatDateTime(t, 'om'), '9 Ebla 2026, 14:05');
    expect(formatDateTime(t, 'en_US'), 'Apr 9, 2026 2:05 PM');
  });

  test('every mapped error code exists in the API contract', () {
    final codes = (jsonDecode(File('../../packages/api-contracts/error-codes.json').readAsStringSync()) as Map).keys
        .toSet();
    expect(mappedErrorCodes.difference(codes), isEmpty);
  });

  test('every mapped code has its own message in every language', () {
    for (final AppLocalizations l in [AppLocalizationsEn(), AppLocalizationsAm(), AppLocalizationsOm()]) {
      for (final code in mappedErrorCodes) {
        final text = problemText(l, ApiProblem(code: code, status: 400));
        expect(text, isNot(l.errorUnknown), reason: '$code in ${l.localeName}');
      }
      expect(problemText(l, const ApiProblem(code: ApiProblem.offline)), l.errorOffline);
    }
  });

  test('an unknown code shows the API detail in English and a generic message in Amharic', () {
    const p = ApiProblem(code: 'SOMETHING_NEW', status: 409, detail: 'Detail from the API.');
    expect(problemText(AppLocalizationsEn(), p), 'Detail from the API.');
    expect(problemText(AppLocalizationsAm(), p), AppLocalizationsAm().errorUnknown);
  });

  test('money is formatted from the decimal string without floating point', () {
    String f(String amount) => formatMoney(MoneyResponse(amount: amount, currency: 'ETB'));
    expect(f('1500'), '1,500 birr');
    expect(f('1234567.5'), '1,234,567.50 birr');
    expect(f('0.10'), '0.10 birr');
    expect(f('-25.00'), '-25 birr');
    expect(f('9007199254740993.01'), '9,007,199,254,740,993.01 birr');
    expect(formatMoney(const MoneyResponse(amount: '1500.00', currency: 'ETB'), 'am'), '1,500 ብር');
    expect(formatMoney(const MoneyResponse(amount: '1500.00', currency: 'USD')), '1,500 USD');
  });
}
