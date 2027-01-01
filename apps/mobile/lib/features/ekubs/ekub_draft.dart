import 'package:api_client/api_client.dart';

/// The Create / Edit Ekub form as plain data: its answers, the rules the API expects, and the
/// dates they lead to. The same rules as the web (apps/web/src/lib/ekub-draft.ts); the API checks
/// everything again.
class Draft {
  String name = '';
  String description = '';
  String visibility = 'PRIVATE';
  String operatingMode = 'TRACKING';
  String amount = '';
  String frequency = 'WEEKLY';

  /// Payments each member makes before the pot goes out (1 to 12): weekly payments, the pot every
  /// 4 weeks is 4.
  int paymentsPerRound = 1;
  String members = '';
  String startDate;
  String payByTime = '18:00';
  String payWithinDays = timing['WEEKLY']!.payWithin;
  String graceHours = timing['WEEKLY']!.grace;
  String payoutAfterDays = timing['WEEKLY']!.payoutAfter;

  /// Who members pay. The organiser or each winner: the organiser needs a paid plan. Digital Ekub's
  /// account (`COMPANY`): no plan, but the organiser accepts the organiser agreement first.
  String collector = 'RECIPIENT_DIRECT';

  /// Editing: who collects now. A change goes through the plan or agreement check again.
  String? savedCollector;

  /// When the organiser collects: which of their receiving accounts members pay into.
  String? payToAccountId;

  /// Editing: the account members pay into now, in words (`telebirr ••4567`), kept unless changed.
  String? currentPayTo;
  String order = 'PREDETERMINED_ROTATION';
  String defaultAfterDays = '14';
  String shortfall = 'BLOCK_UNTIL_SETTLED';
  String lateFee = 'NONE';
  String lateFeeAmount = '';
  String lateFeePercent = '';
  String minKyc = 'L1_BASIC';
  bool approveEach = false;
  String minAge = '18';
  String locale = 'en';
  String agreement = '';

  /// Goal Ekub: what members save for, and the target per member. Both or neither.
  String goalName = '';
  String goalAmount = '';

  /// Editing: the Ekub had a goal, so emptying both answers removes it.
  bool hadGoal = false;

  Draft({DateTime? now}) : startDate = addisDate(14, now ?? DateTime.now());

  /// The answers behind an existing Ekub, for editing it.
  factory Draft.fromGroup(GroupResponse g) {
    final r = g.rules;
    final fee = r.lateFee is Map ? r.lateFee as Map : const {};
    final agreement = r.agreement is Map ? r.agreement as Map : const {};
    final feeAmount = fee['amount'];
    return Draft()
      ..name = g.name
      ..description = g.description ?? ''
      ..visibility = g.visibility
      ..operatingMode = g.operatingMode
      ..amount = r.contribution.amount.replaceFirst(RegExp(r'\.00$'), '')
      ..frequency = r.frequency
      ..paymentsPerRound = r.paymentsPerRound.toInt()
      ..members = '${r.maxMembers}'
      ..startDate = r.startDate.substring(0, 10)
      ..payWithinDays = '${r.deadline.offsetDays ?? 0}'
      ..payByTime = r.deadline.localTime ?? '18:00'
      ..graceHours = '${r.gracePeriodHours}'
      ..payoutAfterDays = '${r.payoutOffsetDays}'
      ..defaultAfterDays = '${r.defaultAfterDays}'
      ..collector = switch (r.contributionCollector) {
        'ORGANIZER' || 'COMPANY' => r.contributionCollector,
        _ => 'RECIPIENT_DIRECT',
      }
      ..savedCollector = r.contributionCollector
      ..currentPayTo = r.payTo == null ? null : '${r.payTo!.accountName} · ${r.payTo!.accountMasked}'
      ..order = r.payoutAllocationMethod
      ..shortfall = r.shortfallPolicy
      ..lateFee = '${fee['type'] ?? 'NONE'}'
      ..lateFeeAmount = feeAmount is Map ? '${feeAmount['amount'] ?? ''}' : (feeAmount is String ? feeAmount : '')
      ..lateFeePercent = fee['basisPoints'] is num ? '${(fee['basisPoints'] as num) / 100}' : ''
      ..minKyc = r.minKycLevel
      ..approveEach = r.requiresJoinApproval
      ..minAge = '${r.membershipRequirements.minAge ?? 18}'
      ..locale = switch (agreement['locale']) {
        'am' => 'am',
        'om' => 'om',
        _ => 'en',
      }
      ..agreement = '${agreement['text'] ?? ''}'
      ..goalName = g.goal?.name ?? ''
      ..goalAmount = g.goal == null ? '' : g.goal!.amount.amount.replaceFirst(RegExp(r'\.00$'), '')
      ..hadGoal = g.goal != null;
  }

  /// A new frequency brings deadline, grace and payout days that fit inside one period.
  void setFrequency(String f) {
    frequency = f;
    final t = timing[f]!;
    payWithinDays = t.payWithin;
    graceHours = t.grace;
    payoutAfterDays = t.payoutAfter;
  }
}

typedef Timing = ({String payWithin, String grace, String payoutAfter, int maxPayWithin});

const Map<String, Timing> timing = {
  'DAILY': (payWithin: '0', grace: '12', payoutAfter: '0', maxPayWithin: 0),
  'WEEKLY': (payWithin: '2', grace: '24', payoutAfter: '1', maxPayWithin: 6),
  'BIWEEKLY': (payWithin: '3', grace: '24', payoutAfter: '1', maxPayWithin: 13),
  'MONTHLY': (payWithin: '5', grace: '48', payoutAfter: '1', maxPayWithin: 27),
};

String _ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// The date in Addis Ababa (UTC+3) [days] from now.
String addisDate(int days, DateTime now) => _ymd(now.toUtc().add(Duration(hours: 3, days: days)));

/// "2,500" or "2500.5" → "2500.00" / "2500.50"; null when it is not an amount.
String? toAmount(String v) {
  final m = RegExp(r'^(\d{1,13})(?:\.(\d{1,2}))?$').firstMatch(v.replaceAll(RegExp(r'[,\s]'), ''));
  if (m == null) return null;
  final whole = m[1]!.replaceFirst(RegExp(r'^0+(?=\d)'), '');
  return '$whole.${(m[2] ?? '').padRight(2, '0')}';
}

int? _whole(String v) => RegExp(r'^\d{1,4}$').hasMatch(v.trim()) ? int.parse(v.trim()) : null;

String addPeriods(String date, String f, int n) {
  final d = DateTime.utc(
    int.parse(date.substring(0, 4)),
    int.parse(date.substring(5, 7)),
    int.parse(date.substring(8, 10)),
  );
  if (f != 'MONTHLY') {
    final days = switch (f) {
      'DAILY' => 1,
      'WEEKLY' => 7,
      _ => 14,
    };
    return _ymd(d.add(Duration(days: days * n)));
  }
  // The same day each month, or the month's last day when it is shorter.
  final last = DateTime.utc(d.year, d.month + n + 1, 0).day;
  return _ymd(DateTime.utc(d.year, d.month + n, d.day < last ? d.day : last));
}

/// What the answers add up to, for the summary at the top of the form.
({MoneyResponse? pot, int? members, String? firstDeadline, String? lastRound}) outlook(Draft d) {
  final amount = toAmount(d.amount);
  final members = _whole(d.members);
  final dated = RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(d.startDate);
  final within = _whole(d.payWithinDays);
  // Every member pays every payment of the round into one pot.
  final k = d.paymentsPerRound.clamp(1, 12);
  return (
    pot: amount != null && members != null ? MoneyResponse(amount: _times(amount, members * k), currency: 'ETB') : null,
    members: members,
    firstDeadline: dated && within != null ? addPeriods(d.startDate, 'DAILY', within) : null,
    lastRound: dated && members != null && members > 0 ? addPeriods(d.startDate, d.frequency, (members - 1) * k) : null,
  );
}

/// An amount times a count, exactly, in santim.
String _times(String amount, int n) {
  final santim = BigInt.parse(amount.replaceAll('.', '')) * BigInt.from(n);
  final s = santim.toString().padLeft(3, '0');
  return '${s.substring(0, s.length - 2)}.${s.substring(s.length - 2)}';
}

String _grouped(String amount) {
  final parts = amount.split('.');
  final w = parts[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return parts.length > 1 && parts[1] != '00' ? '$w.${parts[1]}' : w;
}

/// The agreement in plain words, in the chosen language, from the answers. The organiser can edit it.
String agreementText(Draft d) {
  final amount = toAmount(d.amount);
  final members = _whole(d.members);
  if (amount == null || members == null) return '';
  final days = _whole(d.payWithinDays) ?? 0;
  final feeAmount = d.lateFee == 'FIXED' ? toAmount(d.lateFeeAmount) : null;
  final bp = d.lateFee == 'BASIS_POINTS' ? _feeBasisPoints(d.lateFeePercent) : null;
  // Written the way the API writes them, so an unchanged agreement is recognised there.
  final fixed = feeAmount != null && !RegExp(r'^0+\.00$').hasMatch(feeAmount) ? _grouped(feeAmount) : null;
  final percent = bp == null || bp == 0 ? null : (bp % 100 == 0 ? '${bp ~/ 100}' : '${bp / 100}');
  final sum = _grouped(amount);
  // Several payments a round: each payment has its own deadline and the pot goes out after the last.
  final k = d.paymentsPerRound.clamp(1, 12);
  final pot = _grouped(_times(amount, members * k));
  if (d.locale == 'am') {
    final every = switch (d.frequency) {
      'DAILY' => 'በየቀኑ',
      'WEEKLY' => 'በየሳምንቱ',
      'BIWEEKLY' => 'በየሁለት ሳምንቱ',
      _ => 'በየወሩ',
    };
    final when = k > 1
        ? (days == 0 ? 'ክፍያው በሚከፈትበት ቀን እስከ ${d.payByTime} ድረስ' : 'ክፍያው ከተከፈተ በ$days ቀን ውስጥ እስከ ${d.payByTime} ድረስ')
        : (days == 0 ? 'ዙሩ በሚጀምርበት ቀን እስከ ${d.payByTime} ድረስ' : 'ዙሩ ከጀመረ በ$days ቀን ውስጥ እስከ ${d.payByTime} ድረስ');
    final fee = fixed != null
        ? ' ዘግይቶ የሚከፈል ክፍያ ተጨማሪ $fixed ብር ያስከፍላል።'
        : percent != null
        ? ' ዘግይቶ የሚከፈል ክፍያ ተጨማሪ $percent% ያስከፍላል።'
        : '';
    return 'ይህ ዕቁብ $members አባላት አሉት። እያንዳንዱ አባል $sum ብር $every ይከፍላል፤ $when። '
        '${k > 1 ? '$k ክፍያዎች አንድ ዙር ይሆናሉ፤ ከዙሩ የመጨረሻ ክፍያ በኋላ አንድ አባል ሙሉውን $pot ብር በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ' : 'በየዙሩ አንድ አባል ሙሉውን ገንዘብ በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። '}'
        'ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል።$fee';
  }
  if (d.locale == 'om') {
    final every = switch (d.frequency) {
      'DAILY' => 'guyyaa guyyaan',
      'WEEKLY' => 'torbaniin',
      'BIWEEKLY' => 'torban lamaan',
      _ => "ji'aan",
    };
    final when = k > 1
        ? (days == 0
              ? "guyyaa kaffaltiin banamu hanga sa'aatii ${d.payByTime}tti"
              : "kaffaltiin erga banamee guyyaa $days keessatti, hanga sa'aatii ${d.payByTime}tti")
        : (days == 0
              ? "guyyaa marsaan jalqabu hanga sa'aatii ${d.payByTime}tti"
              : "marsaan erga jalqabee guyyaa $days keessatti, hanga sa'aatii ${d.payByTime}tti");
    final fee = fixed != null
        ? ' Kaffaltiin yeroon hin kaffalamne qarshii $fixed dabalataan kaffalchiisa.'
        : percent != null
        ? ' Kaffaltiin yeroon hin kaffalamne $percent% dabalataan kaffalchiisa.'
        : '';
    return 'Ekubiin kun miseensota $members qaba. Miseensi tokko tokkoon qarshii $sum $every kaffala; $when. '
        '${k > 1 ? 'Kaffaltiin $k marsaa tokko taasisa; kaffaltii marsaa isa dhumaa booda miseensi tokko maallaqa guutuu qarshii $pot tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. ' : 'Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. '}'
        'Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa.$fee';
  }
  final every = switch (d.frequency) {
    'DAILY' => 'every day',
    'WEEKLY' => 'every week',
    'BIWEEKLY' => 'every two weeks',
    _ => 'every month',
  };
  final start = k > 1 ? 'each payment opens' : 'the round starts';
  final when = days == 0
      ? 'by ${d.payByTime} on the day $start'
      : 'by ${d.payByTime}, $days ${days == 1 ? 'day' : 'days'} after $start';
  final fee = fixed != null
      ? ' A late payment costs $fixed birr more.'
      : percent != null
      ? ' A late payment costs $percent% more.'
      : '';
  return 'This Ekub has $members members. Each member pays $sum birr $every, $when. '
      '${k > 1 ? "Every $k payments make one round: after the round's last payment one member receives the whole pot of $pot birr, in the agreed order, and every member receives it once. " : 'Each round one member receives the whole pot, in the agreed order, and every member receives it once. '}'
      'A member who has received the pot keeps paying until the last round.$fee';
}

int? _feeBasisPoints(String v) =>
    RegExp(r'^\d{1,2}(\.\d{1,2})?$').hasMatch(v.trim()) ? (double.parse(v.trim()) * 100).round() : null;

/// Which answer a problem belongs to.
enum DraftField {
  name,
  goalName,
  goalAmount,
  amount,
  members,
  startDate,
  payByTime,
  payWithinDays,
  graceHours,
  payoutAfterDays,
  payTo,
  collector,
  defaultAfterDays,
  lateFeeAmount,
  lateFeePercent,
  minAge,
  agreement,
}

/// What is wrong with an answer: the field, and for ranges the highest allowed value.
typedef DraftProblem = ({DraftField field, int? max, ScheduleIssue? issue});

/// Why the deadline, extra time and hand-over day do not fit together (the API's schedule rule).
enum ScheduleIssue { afterMidnight, payoutNextDay, payoutTooLate, graceTooLong }

/// The hand-over time of the pot, in Addis Ababa (the API's PAYOUT_LOCAL_TIME), in minutes.
const _payoutMinute = 9 * 60;

/// The API's schedule rule, checked before saving: in every round the deadline comes after the
/// round starts (midnight), the pot is handed over (09:00) after the payment is late, and no
/// later than the next round's deadline. Same rule as the web site's `scheduleProblem`.
({DraftField field, ScheduleIssue issue})? scheduleProblem(Draft d) {
  final within = _whole(d.payWithinDays);
  final grace = _whole(d.graceHours);
  final after = _whole(d.payoutAfterDays);
  final time = RegExp(r'^([01]\d|2[0-3]):([0-5]\d)$').firstMatch(d.payByTime);
  if (within == null || grace == null || after == null || time == null) return null;
  final deadline = within * 1440 + int.parse(time[1]!) * 60 + int.parse(time[2]!);
  if (deadline <= 0) return (field: DraftField.payByTime, issue: ScheduleIssue.afterMidnight);
  final late = deadline + grace * 60;
  final lateDay = late ~/ 1440;
  final payout = (lateDay + after) * 1440 + _payoutMinute;
  final earliest = (lateDay + (lateDay * 1440 + _payoutMinute > late ? 0 : 1)) * 1440 + _payoutMinute;
  var gap = switch (d.frequency) {
    'DAILY' => 1,
    'WEEKLY' => 7,
    'BIWEEKLY' => 14,
    _ => 28,
  };
  final members = _whole(d.members);
  if (d.frequency == 'MONTHLY' &&
      members != null &&
      members >= 2 &&
      RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(d.startDate)) {
    final start = DateTime.parse('${d.startDate}T00:00:00Z');
    gap = 1 << 30;
    for (var i = 0; i < members * d.paymentsPerRound.clamp(1, 12) - 1; i++) {
      final a = _sameDayMonthsLater(start, i);
      final b = _sameDayMonthsLater(start, i + 1);
      gap = gap < b.difference(a).inDays ? gap : b.difference(a).inDays;
    }
  }
  final next = gap * 1440 + deadline;
  if (earliest > next) return (field: DraftField.graceHours, issue: ScheduleIssue.graceTooLong);
  if (payout <= late) return (field: DraftField.payoutAfterDays, issue: ScheduleIssue.payoutNextDay);
  if (payout > next) return (field: DraftField.payoutAfterDays, issue: ScheduleIssue.payoutTooLate);
  return null;
}

/// The same day [n] months on, or that month's last day when it is shorter (as the API counts).
DateTime _sameDayMonthsLater(DateTime start, int n) {
  final last = DateTime.utc(start.year, start.month + n + 1, 0).day;
  return DateTime.utc(start.year, start.month + n, start.day < last ? start.day : last);
}

/// Problems to show beside the fields, in form order. Empty when the draft can be sent.
List<DraftProblem> check(Draft d, {DateTime? now}) {
  final out = <DraftProblem>[];
  void bad(DraftField f, [int? max]) => out.add((field: f, max: max, issue: null));
  bool range(String v, int lo, int hi) {
    final n = _whole(v);
    return n != null && n >= lo && n <= hi;
  }

  final members = _whole(d.members);
  final within = _whole(d.payWithinDays);
  final max = timing[d.frequency]!.maxPayWithin;
  if (d.name.trim().length < 3) bad(DraftField.name);
  if (d.goalName.trim().isNotEmpty || d.goalAmount.trim().isNotEmpty) {
    if (d.goalName.trim().length < 3) bad(DraftField.goalName);
    final goal = toAmount(d.goalAmount);
    if (goal == null || goal == '0.00') bad(DraftField.goalAmount);
  }
  final amount = toAmount(d.amount);
  if (amount == null || amount == '0.00') bad(DraftField.amount);
  if (members == null || members < 2 || members > 500) bad(DraftField.members);
  if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(d.startDate) ||
      d.startDate.compareTo(addisDate(1, now ?? DateTime.now())) < 0) {
    bad(DraftField.startDate);
  }
  if (!RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(d.payByTime)) bad(DraftField.payByTime);
  if (within == null || within > max) bad(DraftField.payWithinDays, max);
  if (!range(d.graceHours, 0, 168)) bad(DraftField.graceHours);
  if (!range(d.payoutAfterDays, 0, 14)) bad(DraftField.payoutAfterDays);
  // A public Ekub's members pay Digital Ekub only, never the organizer who opened it.
  if (d.visibility == 'PUBLIC' && d.operatingMode == 'TRACKING' && d.collector != 'COMPANY') {
    bad(DraftField.collector);
  }
  if (d.operatingMode == 'TRACKING' &&
      d.collector == 'ORGANIZER' &&
      d.payToAccountId == null &&
      d.currentPayTo == null) {
    bad(DraftField.payTo);
  }
  if (!out.any(
    (p) => const {
      DraftField.payByTime,
      DraftField.payWithinDays,
      DraftField.graceHours,
      DraftField.payoutAfterDays,
    }.contains(p.field),
  )) {
    final s = scheduleProblem(d);
    if (s != null) out.add((field: s.field, max: null, issue: s.issue));
  }
  if (!range(d.defaultAfterDays, 1, 90)) bad(DraftField.defaultAfterDays);
  if (d.lateFee == 'FIXED' && toAmount(d.lateFeeAmount) == null) bad(DraftField.lateFeeAmount);
  if (d.lateFee == 'BASIS_POINTS' && _feeBasisPoints(d.lateFeePercent) == null) bad(DraftField.lateFeePercent);
  if (!range(d.minAge, 18, 100)) bad(DraftField.minAge);
  if (d.agreement.trim().length < 50) bad(DraftField.agreement);
  return out;
}

/// The rules the API expects. Call it only when [check] found nothing.
RulesInputDto toRules(Draft d, {required bool create}) => RulesInputDto(
  contributionAmount: toAmount(d.amount),
  frequency: d.frequency,
  paymentsPerRound: d.paymentsPerRound.clamp(1, 12),
  maxMembers: int.parse(d.members.trim()),
  startDate: d.startDate,
  deadline: DeadlineDto(offsetDays: int.parse(d.payWithinDays.trim()), localTime: d.payByTime),
  gracePeriodHours: int.parse(d.graceHours.trim()),
  defaultAfterDays: int.parse(d.defaultAfterDays.trim()),
  payoutOffsetDays: int.parse(d.payoutAfterDays.trim()),
  payoutAllocationMethod: d.order,
  contributionCollector: d.operatingMode == 'TRACKING' ? d.collector : 'PLATFORM',
  // Left out, the API keeps the account already chosen; it drops it when nobody collects.
  payTo: d.operatingMode == 'TRACKING' && d.collector == 'ORGANIZER' && d.payToAccountId != null
      ? PayToDto(payoutAccountId: d.payToAccountId!)
      : null,
  shortfallPolicy: d.shortfall,
  lateFee: switch (d.lateFee) {
    'FIXED' => LateFeeDto(type: 'FIXED', amount: toAmount(d.lateFeeAmount)),
    'BASIS_POINTS' => LateFeeDto(type: 'BASIS_POINTS', basisPoints: _feeBasisPoints(d.lateFeePercent)),
    _ => const LateFeeDto(type: 'NONE'),
  },
  minKycLevel: d.minKyc,
  requiresJoinApproval: d.approveEach,
  agreement: AgreementDto(locale: d.locale, text: d.agreement.trim()),
  // Parts of the rules the form does not ask about: sent on create only, so editing never
  // replaces notes written some other way.
  membershipRequirements: create ? MembershipRequirementsDto(minAge: int.parse(d.minAge.trim())) : null,
  cancellationPolicy: create ? const PolicyNotesDto(notes: 'The Ekub can be cancelled only before it starts.') : null,
  exitPolicy: create ? const ExitPolicyDto(exitAfterActivation: 'NOT_ALLOWED') : null,
);

/// The goal to send, or null when there is none. Call it only when [check] found nothing.
GoalDto? toGoal(Draft d) => d.goalName.trim().isEmpty || toAmount(d.goalAmount) == null
    ? null
    : GoalDto(name: d.goalName.trim(), amount: toAmount(d.goalAmount)!);

/// Editing: the organizer emptied the goal of an Ekub that had one, so it is removed.
bool removesGoal(Draft d) => d.hadGoal && toGoal(d) == null;

/// Which answer an API field error belongs to.
const apiField = {
  'name': DraftField.name,
  'goal.name': DraftField.goalName,
  'goal.amount': DraftField.goalAmount,
  'rules.contributionAmount': DraftField.amount,
  'rules.maxMembers': DraftField.members,
  'rules.startDate': DraftField.startDate,
  'rules.deadline.offsetDays': DraftField.payWithinDays,
  'rules.deadline.localTime': DraftField.payByTime,
  'rules.gracePeriodHours': DraftField.graceHours,
  'rules.payoutOffsetDays': DraftField.payoutAfterDays,
  'rules.defaultAfterDays': DraftField.defaultAfterDays,
  'rules.payTo': DraftField.payTo,
  'rules.contributionCollector': DraftField.collector,
  'rules.payTo.payoutAccountId': DraftField.payTo,
  'rules.lateFee.amount': DraftField.lateFeeAmount,
  'rules.lateFee.basisPoints': DraftField.lateFeePercent,
  'rules.membershipRequirements.minAge': DraftField.minAge,
  'rules.agreement.text': DraftField.agreement,
};
