import 'package:digital_ekub/features/ekubs/ekub_draft.dart';
import 'package:flutter_test/flutter_test.dart';

final now = DateTime.parse('2026-12-19T22:30:00Z'); // already the 20th in Addis Ababa

Draft filled({void Function(Draft d)? change}) {
  final d = Draft(now: now)
    ..name = 'Merkato Traders'
    ..amount = '2,500'
    ..members = '12';
  change?.call(d);
  if (d.agreement.isEmpty) d.agreement = agreementText(d);
  return d;
}

void main() {
  test('counts days in Addis Ababa', () {
    expect(addisDate(0, now), '2026-12-20');
    expect(addisDate(1, now), '2026-12-21');
    expect(Draft(now: now).startDate, '2027-01-03');
  });

  test('reads amounts the way people type them', () {
    expect(toAmount('2,500'), '2500.00');
    expect(toAmount(' 10 000.5 '), '10000.50');
    expect(toAmount('0075'), '75.00');
    for (final bad in ['', '-5', '1.234', '2500 birr']) {
      expect(toAmount(bad), isNull, reason: bad);
    }
  });

  test('shows what the answers add up to', () {
    final o = outlook(
      filled(
        change: (d) => d
          ..startDate = '2027-01-04'
          ..payWithinDays = '2',
      ),
    );
    expect(o.pot?.amount, '30000.00');
    expect(o.members, 12);
    expect(o.firstDeadline, '2027-01-06');
    expect(o.lastRound, '2027-03-22');
  });

  test('monthly rounds keep the day, or the last day of a shorter month', () {
    expect(addPeriods('2027-01-31', 'MONTHLY', 1), '2027-02-28');
    expect(addPeriods('2027-01-15', 'MONTHLY', 11), '2027-12-15');
    expect(addPeriods('2027-01-01', 'BIWEEKLY', 2), '2027-01-29');
  });

  test('a filled form has nothing to fix', () {
    expect(check(filled(), now: now), isEmpty);
  });

  test('each wrong answer is named, in form order', () {
    final d = filled(
      change: (d) => d
        ..name = 'ab'
        ..members = '501'
        ..startDate = '2026-12-20'
        ..frequency = 'DAILY'
        ..payWithinDays = '2'
        ..graceHours = '200'
        ..lateFee = 'FIXED'
        ..lateFeeAmount = 'x'
        ..minAge = '17'
        ..agreement = 'Too short',
    );
    final problems = check(d, now: now);
    expect(problems.map((p) => p.field), [
      DraftField.name,
      DraftField.members,
      DraftField.startDate,
      DraftField.payWithinDays,
      DraftField.graceHours,
      DraftField.lateFeeAmount,
      DraftField.minAge,
      DraftField.agreement,
    ]);
    expect(problems.firstWhere((p) => p.field == DraftField.payWithinDays).max, 0);
  });

  test('the agreement is written from the answers, in English or Amharic', () {
    final en = agreementText(
      filled(
        change: (d) => d
          ..lateFee = 'FIXED'
          ..lateFeeAmount = '50',
      ),
    );
    expect(en, startsWith('This Ekub has 12 members. Each member pays 2,500 birr every week, by 18:00, 2 days after'));
    expect(en, endsWith('A late payment costs 50 birr more.'));

    final am = agreementText(filled(change: (d) => d..locale = 'am'));
    expect(am, contains('12 አባላት'));
    expect(am, contains('2,500 ብር በየሳምንቱ'));

    expect(agreementText(Draft(now: now)), isEmpty);
  });

  test('changing how often moves the deadlines to that rhythm', () {
    final d = Draft(now: now)..setFrequency('MONTHLY');
    expect(d.payWithinDays, '5');
    expect(d.graceHours, '48');
  });

  test('an organiser who collects must say which account members pay into', () {
    final d = filled(change: (d) => d.collector = 'ORGANIZER');
    expect(check(d).map((p) => p.field), contains(DraftField.payTo));

    d.payToAccountId = '0190f3f0-0000-7000-8000-000000000001';
    expect(check(d), isEmpty);
    expect(toRules(d, create: true).toJson()['payTo'], {'payoutAccountId': d.payToAccountId});

    // Members paying the one whose turn it is need no account here, and none is sent.
    d.collector = 'RECIPIENT_DIRECT';
    expect(check(d), isEmpty);
    expect(toRules(d, create: true).toJson().containsKey('payTo'), isFalse);
  });

  test('editing keeps the account already chosen unless another is picked', () {
    final d = filled(
      change: (d) => d
        ..collector = 'ORGANIZER'
        ..currentPayTo = 'Abebe Kebede · +2519****4567',
    );
    expect(check(d), isEmpty);
    expect(toRules(d, create: false).toJson().containsKey('payTo'), isFalse);
  });

  test('a goal needs both a name and a target, and emptying it removes it', () {
    final d = Draft(now: DateTime.utc(2026, 12, 20))
      ..name = 'Merkato Traders'
      ..amount = '2500'
      ..members = '12'
      ..agreement = 'x' * 60
      ..goalName = 'School fees';
    expect(check(d, now: DateTime.utc(2026, 12, 20)).map((p) => p.field), contains(DraftField.goalAmount));
    d.goalAmount = '12,000';
    expect(check(d, now: DateTime.utc(2026, 12, 20)).map((p) => p.field), isNot(contains(DraftField.goalAmount)));
    expect(toGoal(d)?.toJson(), {'name': 'School fees', 'amount': '12000.00'});
    expect(removesGoal(d), isFalse);
    d
      ..hadGoal = true
      ..goalName = ''
      ..goalAmount = '';
    expect(toGoal(d), isNull);
    expect(removesGoal(d), isTrue);
  });
}
