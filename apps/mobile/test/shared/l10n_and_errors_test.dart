import 'dart:convert';
import 'dart:io';

import 'package:api_client/api_client.dart';
import 'package:digital_ekub/core/net/problem.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:digital_ekub/l10n/app_localizations_am.dart';
import 'package:digital_ekub/l10n/app_localizations_en.dart';
import 'package:digital_ekub/shared/errors.dart';
import 'package:digital_ekub/shared/format.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> arb(String locale) =>
    jsonDecode(File('lib/l10n/app_$locale.arb').readAsStringSync()) as Map<String, dynamic>;

void main() {
  test('Amharic has every English message (and no extras)', () {
    Set<String> keys(Map<String, dynamic> m) => m.keys.where((k) => !k.startsWith('@')).toSet();
    expect(keys(arb('am')), keys(arb('en')));
  });

  test('every mapped error code exists in the API contract', () {
    final codes = (jsonDecode(File('../../packages/api-contracts/error-codes.json').readAsStringSync()) as Map).keys
        .toSet();
    expect(mappedErrorCodes.difference(codes), isEmpty);
  });

  test('every mapped code has its own message in both languages', () {
    for (final AppLocalizations l in [AppLocalizationsEn(), AppLocalizationsAm()]) {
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
