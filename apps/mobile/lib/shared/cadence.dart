import '../l10n/app_localizations.dart';

/*
 * How often members pay and how often the pot goes out, in plain words. An Ekub may collect
 * several payments before one pot goes out (members pay every week, the pot every 4 weeks).
 * Mirrors the website's lib/cadence.ts.
 */

/// Which of the round's payments this is, named by how often members pay: "Week 2 of 4".
String paymentOfRound(AppLocalizations l, String? frequency, int n, int of) => switch (frequency) {
  'DAILY' => l.payOfRoundDay('$n', '$of'),
  'WEEKLY' => l.payOfRoundWeek('$n', '$of'),
  'MONTHLY' => l.payOfRoundMonth('$n', '$of'),
  _ => l.payOfRoundPayment('$n', '$of'),
};

/// "Members pay every week; the pot goes out every 4 weeks."
String potCycle(AppLocalizations l, String? frequency, int k) {
  if (k <= 1) return l.potCycleEach;
  return switch (frequency) {
    'DAILY' => l.potCycleDays('$k'),
    'WEEKLY' => l.potCycleWeeks('$k'),
    'BIWEEKLY' => l.potCycleBiweekly('${2 * k}'),
    _ => l.potCycleMonths('$k'),
  };
}

/// Short picker label: "Every 4 weeks".
String potEveryLabel(AppLocalizations l, String? frequency, int k) {
  if (k <= 1) return l.potEveryEach;
  return switch (frequency) {
    'DAILY' => l.potEveryDays('$k'),
    'WEEKLY' => l.potEveryWeeks('$k'),
    'BIWEEKLY' => l.potEveryWeeks('${2 * k}'),
    _ => l.potEveryMonths('$k'),
  };
}

/// "This week's pot is full", by how long one pot takes to fill: the payout cycle, not how often
/// members pay (weekly payments, a pot every 4 weeks: "This month's pot is full").
String potFullTitle(AppLocalizations l, String? frequency, [int k = 1]) {
  final days = const {'DAILY': 1, 'WEEKLY': 7, 'BIWEEKLY': 14, 'MONTHLY': 30}[frequency] ?? 0;
  final span = days * (k < 1 ? 1 : k);
  if (span == 1) return l.potFullToday;
  if (span == 7) return l.potFullWeek;
  if (span >= 28 && span <= 35) return l.potFullMonth;
  if (span == 360) return l.potFullYear;
  return l.potFullRound;
}

/// "Round 3", or "Round 3 · Week 2 of 4" when members pay several times a round.
String roundAndPayment(AppLocalizations l, num roundNumber, {num? payment, num? paymentsPerRound, String? frequency}) {
  final round = l.roundNumber('$roundNumber');
  final k = (paymentsPerRound ?? 1).toInt();
  if (k <= 1) return round;
  return '$round · ${paymentOfRound(l, frequency, (payment ?? 1).toInt(), k)}';
}
