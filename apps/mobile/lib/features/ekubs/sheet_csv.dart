import 'package:api_client/api_client.dart';

/// The words the file is written in, so the CSV comes out in the app's language.
class CsvWords {
  const CsvWords({
    required this.member,
    required this.turn,
    required this.round,
    required this.state,
    required this.id,
    required this.by,
    required this.confirmed,
    required this.date,
  });

  final String member, turn, id, confirmed;
  final String Function(int n, String due) round;
  final String Function(String state) state;
  final String Function(String name) by;
  final String Function(DateTime t) date;
}

/// Quotes a field when it needs it, and stops Excel reading "=…" as a formula.
String csvField(String v) {
  final safe = RegExp(r'^[=+\-@\t\r]').hasMatch(v) ? "'$v" : v;
  return RegExp('[",\n\r;]').hasMatch(safe) ? '"${safe.replaceAll('"', '""')}"' : safe;
}

String _cell(SheetCell? c, CsvWords w) {
  if (c == null) return '';
  return [
    w.state(c.state),
    if (c.amount != null) '${c.amount!.amount} ${c.amount!.currency}',
    if (c.paidAt != null) w.date(c.paidAt!),
    if (c.externalReference != null) '${w.id} ${c.externalReference!.toUpperCase()}',
    if (c.state == 'PAID' && c.confirmedBy?.displayName != null) w.by(c.confirmedBy!.displayName!),
  ].join(' | ');
}

/// The payment table as a CSV file Excel opens as a grid: a row per member, a column per round,
/// the confirmed total per round at the bottom. The website writes the same file.
String sheetCsv(List<SheetRound> rounds, List<SheetMember> members, List<SheetCell> cells, CsvWords w) {
  final at = {for (final c in cells) '${c.membershipId}:${c.roundNumber}': c};
  final lines = <List<String>>[
    [w.member, w.turn, for (final r in rounds) w.round(r.roundNumber.toInt(), w.date(r.dueAt))],
    for (final m in members)
      [
        m.displayName,
        m.position == null ? '' : '${m.position}',
        for (final r in rounds) _cell(at['${m.membershipId}:${r.roundNumber}'], w),
      ],
    [w.confirmed, '', for (final r in rounds) '${r.confirmed.amount} / ${r.expected.amount} ${r.expected.currency}'],
  ];
  // The byte-order mark makes Excel read Amharic and Afaan Oromo names as UTF-8.
  return '\uFEFF${lines.map((l) => l.map(csvField).join(',')).join('\r\n')}\r\n';
}
