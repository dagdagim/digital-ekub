/// Normalises an Ethiopian mobile number to E.164 (`+2519…` / `+2517…`), or null when it is
/// not one (docs/01: 09…, 07…, 9…, 7…, 2519…, +2519… are accepted; spaces and dashes ignored).
/// The API validates again; this only gives quick feedback.
String? normalisePhone(String input) {
  final digits = input.replaceAll(RegExp(r'[\s\-().]'), '');
  final m = RegExp(r'^(?:\+?251|0)?([79]\d{8})$').firstMatch(digits);
  return m == null ? null : '+251${m[1]}';
}

final _pin = RegExp(r'^\d{6}$');

bool isPin(String s) => _pin.hasMatch(s);
