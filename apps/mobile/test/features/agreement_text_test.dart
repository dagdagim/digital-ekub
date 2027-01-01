import 'package:digital_ekub/features/ekubs/ekub_draft.dart';
import 'package:flutter_test/flutter_test.dart';

// Word for word the sentences in apps/api/src/modules/ekub/domain/standard-agreement.spec.ts and
// apps/web/tests/agreement-text.test.ts: the API recognises an unchanged agreement by them.
const dailyEn =
    'This Ekub has 10 members. Each member pays 5,000 birr every day, by 18:00 on the day the round starts. Each round one member receives the whole pot, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round.';
const dailyAm =
    'ይህ ዕቁብ 10 አባላት አሉት። እያንዳንዱ አባል 5,000 ብር በየቀኑ ይከፍላል፤ ዙሩ በሚጀምርበት ቀን እስከ 18:00 ድረስ። በየዙሩ አንድ አባል ሙሉውን ገንዘብ በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል።';
const dailyOm =
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 guyyaa guyyaan kaffala; guyyaa marsaan jalqabu hanga sa'aatii 18:00tti. Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa.";
const weeklyEn =
    'This Ekub has 10 members. Each member pays 5,000 birr every week, by 18:00, 2 days after the round starts. Each round one member receives the whole pot, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round. A late payment costs 100 birr more.';
const weeklyOm =
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 torbaniin kaffala; marsaan erga jalqabee guyyaa 2 keessatti, hanga sa'aatii 18:00tti. Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa. Kaffaltiin yeroon hin kaffalamne qarshii 100 dabalataan kaffalchiisa.";
const fourEn =
    "This Ekub has 10 members. Each member pays 5,000 birr every week, by 18:00, 2 days after each payment opens. Every 4 payments make one round: after the round's last payment one member receives the whole pot of 200,000 birr, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round. A late payment costs 100 birr more.";
const fourAm =
    'ይህ ዕቁብ 10 አባላት አሉት። እያንዳንዱ አባል 5,000 ብር በየሳምንቱ ይከፍላል፤ ክፍያው ከተከፈተ በ2 ቀን ውስጥ እስከ 18:00 ድረስ። 4 ክፍያዎች አንድ ዙር ይሆናሉ፤ ከዙሩ የመጨረሻ ክፍያ በኋላ አንድ አባል ሙሉውን 200,000 ብር በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል። ዘግይቶ የሚከፈል ክፍያ ተጨማሪ 100 ብር ያስከፍላል።';
const fourOm =
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 torbaniin kaffala; kaffaltiin erga banamee guyyaa 2 keessatti, hanga sa'aatii 18:00tti. Kaffaltiin 4 marsaa tokko taasisa; kaffaltii marsaa isa dhumaa booda miseensi tokko maallaqa guutuu qarshii 200,000 tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa. Kaffaltiin yeroon hin kaffalamne qarshii 100 dabalataan kaffalchiisa.";

Draft daily() => Draft()
  ..name = 'New Year Ekub'
  ..amount = '5000'
  ..members = '10'
  ..frequency = 'DAILY'
  ..payWithinDays = '0'
  ..payByTime = '18:00'
  ..graceHours = '12'
  ..payoutAfterDays = '0';

Draft weekly() => daily()
  ..frequency = 'WEEKLY'
  ..payWithinDays = '2'
  ..lateFee = 'FIXED'
  ..lateFeeAmount = '100';

void main() {
  test('the agreement is written in English, Amharic and Afaan Oromo, the same words as the API', () {
    expect(agreementText(daily()), dailyEn);
    expect(agreementText(daily()..locale = 'am'), dailyAm);
    expect(agreementText(daily()..locale = 'om'), dailyOm);
    expect(agreementText(weekly()), weeklyEn);
    expect(agreementText(weekly()..locale = 'om'), weeklyOm);
  });

  test('four payments a round: the pot and the words follow the payout cycle, like the API', () {
    final four = weekly()..paymentsPerRound = 4;
    expect(agreementText(four), fourEn);
    expect(agreementText(four..locale = 'am'), fourAm);
    expect(agreementText(four..locale = 'om'), fourOm);
    // One payment a round keeps the words members already signed.
    expect(agreementText(weekly()..paymentsPerRound = 1), weeklyEn);
    expect(outlook(weekly()..paymentsPerRound = 4).pot?.amount, '200000.00');
  });

  test('a public Ekub pays Digital Ekub only', () {
    final pub = weekly()
      ..visibility = 'PUBLIC'
      ..collector = 'ORGANIZER';
    expect(check(pub).map((p) => p.field), contains(DraftField.collector));
    expect(check(pub..collector = 'COMPANY').map((p) => p.field), isNot(contains(DraftField.collector)));
    expect(toRules(weekly()..paymentsPerRound = 4, create: true).paymentsPerRound, 4);
  });

  test('a pot handed over before payments are late is caught before saving', () {
    final same = daily()
      ..graceHours = '0'
      ..payoutAfterDays = '0';
    expect(scheduleProblem(same)?.issue, ScheduleIssue.payoutNextDay);
    expect(check(same).map((p) => p.issue), contains(ScheduleIssue.payoutNextDay));
    expect(scheduleProblem(same..payoutAfterDays = '1'), isNull);
    expect(scheduleProblem(daily()), isNull);
    expect(scheduleProblem(daily()..graceHours = '24')?.field, DraftField.graceHours);
    expect(scheduleProblem(weekly()..payoutAfterDays = '14')?.issue, ScheduleIssue.payoutTooLate);
    expect(scheduleProblem(daily()..payByTime = '00:00')?.issue, ScheduleIssue.afterMidnight);
  });
}
