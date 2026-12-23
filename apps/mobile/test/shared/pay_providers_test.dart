import 'package:digital_ekub/shared/pay_providers.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  ({AccountProblem? number, AccountProblem? holder, AccountProblem? provider}) check(
    String provider,
    String number, [
    String holder = 'Abebe Kebede',
  ]) => checkAccount(provider: provider, number: number, holder: holder);

  test('a CBE bank account number under CBE Birr says to pick the bank instead', () {
    // The case from the screenshot: CBE Birr with a 13-digit CBE account number.
    expect(check('CBE_BIRR', '1000281513536').number, AccountProblem.cbeAccountForWallet);
    expect(check('BANK:CBE', '1000281513536').number, isNull);
  });

  test('wallets take an Ethiopian mobile number in any usual spelling', () {
    for (final n in ['0911234567', '0911 234 567', '+251911234567', '251711234567', '0711-234-567']) {
      expect(check('TELEBIRR', n).number, isNull, reason: n);
    }
    expect(check('MPESA_ET', '0811234567').number, AccountProblem.walletPhone);
    expect(check('TELEBIRR', '12345').number, AccountProblem.walletPhone);
  });

  test('banks take 8 to 20 digits, and say so when given a phone number', () {
    expect(check('BANK:AWASH', '01320123456700').number, isNull);
    expect(check('BANK:AWASH', '0911234567').number, AccountProblem.phoneForBank);
    expect(check('BANK:DASHEN', '1234').number, AccountProblem.bankNumber);
    expect(check('BANK:DASHEN', '12345678901234567890123').number, AccountProblem.bankNumber);
  });

  test('a provider and a name are needed', () {
    expect(check('', '0911234567').provider, AccountProblem.provider);
    expect(check('', '0911234567').number, isNull);
    expect(check('TELEBIRR', '0911234567', ' ').holder, AccountProblem.holder);
    expect(check('TELEBIRR', '0911234567', 'አበበ ከበደ').holder, isNull);
    expect(check('TELEBIRR', '0911234567', '12 Abebe').holder, AccountProblem.holder);
  });

  test('names, logos and cleaned numbers', () {
    expect(providerName('TELEBIRR'), 'telebirr');
    expect(providerName('BANK:CBE'), 'Commercial Bank of Ethiopia');
    expect(providerName('BANK:ZEMEN'), 'ZEMEN');
    expect(payProviders.map((p) => p.asset).toSet(), hasLength(payProviders.length));
    expect(cleanAccountNumber('0911 234-567'), '0911234567');
    expect(cleanAccountNumber('+251 911 234 567'), '+251911234567');
  });
}
