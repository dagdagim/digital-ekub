import 'package:api_client/api_client.dart';
import 'package:intl/intl.dart';

/// `1,500.00 ETB`. Money stays a decimal string end to end: never parsed into a double.
String formatMoney(MoneyResponse m) {
  final negative = m.amount.startsWith('-');
  final raw = negative ? m.amount.substring(1) : m.amount;
  final dot = raw.indexOf('.');
  final whole = dot < 0 ? raw : raw.substring(0, dot);
  final fraction = dot < 0 ? '00' : raw.substring(dot + 1).padRight(2, '0');
  final grouped = whole.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return '${negative ? '-' : ''}$grouped.$fraction ${m.currency}';
}

/// Date and time in the app language, in local time.
String formatDateTime(DateTime t, String locale) => DateFormat.yMMMd(locale).add_jm().format(t.toLocal());

String formatDate(DateTime t, String locale) => DateFormat.yMMMd(locale).format(t.toLocal());

/// `ROUND_STARTED` → `Round started` (status values the design team will style).
String humanize(String code) {
  final s = code.replaceAll('_', ' ').toLowerCase();
  return s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
}
