import 'package:api_client/api_client.dart';
import 'package:intl/intl.dart';

/// `1,500 birr`, or `1,500.50 birr` when there are santim: the way people say and write it. Other
/// currencies keep their code. Money stays a decimal string end to end: never parsed into a double.
String formatMoney(MoneyResponse m, [String locale = 'en']) {
  final negative = m.amount.startsWith('-');
  final raw = negative ? m.amount.substring(1) : m.amount;
  final dot = raw.indexOf('.');
  final whole = dot < 0 ? raw : raw.substring(0, dot);
  final fraction = dot < 0 ? '00' : raw.substring(dot + 1).padRight(2, '0');
  final grouped = whole.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  final santim = int.tryParse(fraction) == 0 ? '' : '.$fraction';
  final currency = m.currency != 'ETB'
      ? m.currency
      : locale == 'am'
      ? 'ብር'
      : 'birr';
  return '${negative ? '-' : ''}$grouped$santim $currency';
}

/// Gregorian months in Afaan Oromo: the intl package has no Oromo date data.
const _oromoMonths = [
  'Amajjii',
  'Guraandhala',
  'Bitootessa',
  'Ebla',
  'Caamsaa',
  'Waxabajjii',
  'Adooleessa',
  'Hagayya',
  'Fulbaana',
  'Onkoloolessa',
  'Sadaasa',
  'Muddee',
];

/// Date and time in the app language, in local time.
String formatDateTime(DateTime t, String locale) {
  final local = t.toLocal();
  if (locale == 'om') {
    String two(int n) => n.toString().padLeft(2, '0');
    return '${formatDate(local, locale)}, ${two(local.hour)}:${two(local.minute)}';
  }
  // intl puts a narrow no-break space before AM/PM, which Archivo has no glyph for: "12:30AM".
  return DateFormat.yMMMd(locale).add_jm().format(local).replaceAll('\u202f', ' ');
}

String formatDate(DateTime t, String locale) {
  final local = t.toLocal();
  if (locale == 'om') return '${local.day} ${_oromoMonths[local.month - 1]} ${local.year}';
  return DateFormat.yMMMd(locale).format(local);
}

/// `ROUND_STARTED` → `Round started`.
String humanize(String code) {
  final s = code.replaceAll('_', ' ').toLowerCase();
  return s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
}
