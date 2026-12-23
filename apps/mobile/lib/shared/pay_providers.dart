import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../app/lite_mode.dart';
import 'theme/tokens.dart';

/// A wallet or bank the money can come from or go to. The same list and codes as the web
/// (apps/web/src/lib/form-copy.ts PROVIDERS); the API checks the codes again.
class PayProvider {
  const PayProvider(this.code, this.name, this.asset);

  final String code, name, asset;

  bool get isBank => code.startsWith('BANK:');
}

const payProviders = [
  PayProvider('TELEBIRR', 'telebirr', 'assets/providers/telebirr.png'),
  PayProvider('CBE_BIRR', 'CBE Birr', 'assets/providers/cbe-birr.png'),
  PayProvider('MPESA_ET', 'M-Pesa', 'assets/providers/m-pesa.png'),
  PayProvider('BANK:CBE', 'Commercial Bank of Ethiopia', 'assets/providers/cbe.png'),
  PayProvider('BANK:AWASH', 'Awash Bank', 'assets/providers/awash.png'),
  PayProvider('BANK:ABYSSINIA', 'Bank of Abyssinia', 'assets/providers/abyssinia.png'),
  PayProvider('BANK:DASHEN', 'Dashen Bank', 'assets/providers/dashen.png'),
  PayProvider('BANK:HIBRET', 'Hibret Bank', 'assets/providers/hibret.png'),
];

PayProvider? payProvider(String code) => payProviders.where((p) => p.code == code).firstOrNull;

/// `TELEBIRR` → `telebirr`; an unknown bank code keeps its own name.
String providerName(String code) => payProvider(code)?.name ?? code.replaceFirst('BANK:', '');

bool isBankCode(String code) => code.startsWith('BANK:');

/// The provider's logo on a white tile, so each mark keeps its own colours in both themes. A
/// provider without a bundled logo gets its initials.
class ProviderLogo extends ConsumerWidget {
  const ProviderLogo(this.code, {super.key, this.size = 40});

  final String code;
  final double size;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Lite mode shows initials instead of logos.
    final p = ref.watch(liteModeProvider) ? null : payProvider(code);
    final c = context.colors;
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        padding: EdgeInsets.all(size * 0.1),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(size * 0.24),
          border: Border.all(color: c.line),
        ),
        alignment: Alignment.center,
        child: p == null
            ? Text(
                providerName(code).characters.take(2).toString().toUpperCase(),
                style: TextStyle(fontSize: size * 0.32, fontWeight: FontWeight.w700, color: EkubColors.sunInk),
              )
            : Image.asset(p.asset, fit: BoxFit.contain, filterQuality: FilterQuality.medium),
      ),
    );
  }
}

/// What is wrong with a payout account's answers (the web's checkAccount); null when it can be sent.
enum AccountProblem { provider, cbeAccountForWallet, phoneForBank, bankNumber, walletPhone, holder }

String _digits(String v) => v.replaceAll(RegExp(r'[\s\-().]'), '');

bool isEthiopianMobile(String v) => RegExp(r'^(?:\+?251|0)?[79]\d{8}$').hasMatch(_digits(v));

({AccountProblem? number, AccountProblem? holder, AccountProblem? provider}) checkAccount({
  required String provider,
  required String number,
  required String holder,
}) {
  AccountProblem? numberProblem;
  final n = _digits(number);
  if (provider.isNotEmpty) {
    if (provider == 'CBE_BIRR' && RegExp(r'^1000\d{9}$').hasMatch(n)) {
      numberProblem = AccountProblem.cbeAccountForWallet;
    } else if (isBankCode(provider)) {
      if (isEthiopianMobile(number) && n.length <= 13 && !n.startsWith('1000')) {
        numberProblem = AccountProblem.phoneForBank;
      } else if (!RegExp(r'^\d{8,20}$').hasMatch(n)) {
        numberProblem = AccountProblem.bankNumber;
      }
    } else if (!isEthiopianMobile(number)) {
      numberProblem = AccountProblem.walletPhone;
    }
  }
  final holderOk = RegExp(r"^[\p{L}\p{M}][\p{L}\p{M}' .-]{1,199}$", unicode: true).hasMatch(holder.trim());
  return (
    provider: provider.isEmpty ? AccountProblem.provider : null,
    number: numberProblem,
    holder: holderOk ? null : AccountProblem.holder,
  );
}

/// The number as the API wants it: digits only (a leading + kept for phones).
String cleanAccountNumber(String v) => _digits(v);
