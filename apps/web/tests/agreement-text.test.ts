import { describe, expect, it } from 'vitest';
import { agreementText, check, emptyDraft, scheduleProblem, type Draft } from '@/lib/ekub-draft';

// Word for word the sentences in apps/api/src/modules/ekub/domain/standard-agreement.spec.ts:
// the API recognises an unchanged agreement by these words and shows it in every language.
const EXPECTED = {
  dailyEn:
    'This Ekub has 10 members. Each member pays 5,000 birr every day, by 18:00 on the day the round starts. Each round one member receives the whole pot, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round.',
  dailyAm:
    'ይህ ዕቁብ 10 አባላት አሉት። እያንዳንዱ አባል 5,000 ብር በየቀኑ ይከፍላል፤ ዙሩ በሚጀምርበት ቀን እስከ 18:00 ድረስ። በየዙሩ አንድ አባል ሙሉውን ገንዘብ በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል።',
  dailyOm:
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 guyyaa guyyaan kaffala; guyyaa marsaan jalqabu hanga sa'aatii 18:00tti. Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa.",
  weeklyEn:
    'This Ekub has 10 members. Each member pays 5,000 birr every week, by 18:00, 2 days after the round starts. Each round one member receives the whole pot, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round. A late payment costs 100 birr more.',
  weeklyOm:
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 torbaniin kaffala; marsaan erga jalqabee guyyaa 2 keessatti, hanga sa'aatii 18:00tti. Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa. Kaffaltiin yeroon hin kaffalamne qarshii 100 dabalataan kaffalchiisa.",
  fourEn:
    "This Ekub has 10 members. Each member pays 5,000 birr every week, by 18:00, 2 days after each payment opens. Every 4 payments make one round: after the round's last payment one member receives the whole pot of 200,000 birr, in the agreed order, and every member receives it once. A member who has received the pot keeps paying until the last round. A late payment costs 100 birr more.",
  fourAm:
    'ይህ ዕቁብ 10 አባላት አሉት። እያንዳንዱ አባል 5,000 ብር በየሳምንቱ ይከፍላል፤ ክፍያው ከተከፈተ በ2 ቀን ውስጥ እስከ 18:00 ድረስ። 4 ክፍያዎች አንድ ዙር ይሆናሉ፤ ከዙሩ የመጨረሻ ክፍያ በኋላ አንድ አባል ሙሉውን 200,000 ብር በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል። ዘግይቶ የሚከፈል ክፍያ ተጨማሪ 100 ብር ያስከፍላል።',
  fourOm:
    "Ekubiin kun miseensota 10 qaba. Miseensi tokko tokkoon qarshii 5,000 torbaniin kaffala; kaffaltiin erga banamee guyyaa 2 keessatti, hanga sa'aatii 18:00tti. Kaffaltiin 4 marsaa tokko taasisa; kaffaltii marsaa isa dhumaa booda miseensi tokko maallaqa guutuu qarshii 200,000 tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa. Kaffaltiin yeroon hin kaffalamne qarshii 100 dabalataan kaffalchiisa.",
};

const daily = (over: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(Date.parse('2026-12-19T09:00:00Z')),
  name: 'New Year Ekub',
  amount: '5000',
  members: '10',
  frequency: 'DAILY',
  payWithinDays: '0',
  payByTime: '18:00',
  graceHours: '12',
  payoutAfterDays: '0',
  ...over,
});

describe('the agreement written from the answers', () => {
  it('is written in English, Amharic and Afaan Oromo, the same words as the API', () => {
    expect(agreementText(daily())).toBe(EXPECTED.dailyEn);
    expect(agreementText(daily({ locale: 'am' }))).toBe(EXPECTED.dailyAm);
    expect(agreementText(daily({ locale: 'om' }))).toBe(EXPECTED.dailyOm);
    const weekly = {
      frequency: 'WEEKLY' as const,
      payWithinDays: '2',
      lateFee: 'FIXED' as const,
      lateFeeAmount: '100',
    };
    expect(agreementText(daily(weekly))).toBe(EXPECTED.weeklyEn);
    expect(agreementText(daily({ ...weekly, locale: 'om' }))).toBe(EXPECTED.weeklyOm);
  });

  it('says how many payments make a round and the whole pot, the same words as the API', () => {
    const four = {
      frequency: 'WEEKLY' as const,
      payWithinDays: '2',
      lateFee: 'FIXED' as const,
      lateFeeAmount: '100',
      paymentsPerRound: '4',
    };
    expect(agreementText(daily(four))).toBe(EXPECTED.fourEn);
    expect(agreementText(daily({ ...four, locale: 'am' }))).toBe(EXPECTED.fourAm);
    expect(agreementText(daily({ ...four, locale: 'om' }))).toBe(EXPECTED.fourOm);
  });

  it('starts in the language asked for', () => {
    expect(emptyDraft(Date.now(), 'om').locale).toBe('om');
    expect(emptyDraft().locale).toBe('en');
  });
});

describe('the schedule, checked before saving', () => {
  it('asks for the pot 1 day later when it would be handed over before payments are late', () => {
    // Daily, due 18:00, no extra time, pot the same day: 09:00 comes before 18:00.
    const d = daily({ graceHours: '0', payoutAfterDays: '0' });
    expect(scheduleProblem(d)?.field).toBe('payoutAfterDays');
    expect(check(d)).toHaveProperty('payoutAfterDays');
    expect(scheduleProblem(daily({ graceHours: '0', payoutAfterDays: '1' }))).toBeNull();
    // The defaults: late at 06:00 the next day, pot at 09:00 that day.
    expect(scheduleProblem(daily())).toBeNull();
  });

  it('points at the extra time when the pot would come after the next deadline', () => {
    // Late at 18:00 the next day: the next round's payment (18:00 that day) is already due.
    expect(scheduleProblem(daily({ graceHours: '24' }))?.field).toBe('graceHours');
    // Weekly: 2 days late hand-over still fits; 14 days does not.
    const weekly = daily({ frequency: 'WEEKLY', payWithinDays: '2', graceHours: '24' });
    expect(scheduleProblem({ ...weekly, payoutAfterDays: '1' })).toBeNull();
    expect(scheduleProblem({ ...weekly, payoutAfterDays: '14' })?.field).toBe('payoutAfterDays');
  });

  it('wants a deadline after midnight on the opening day', () => {
    expect(scheduleProblem(daily({ payByTime: '00:00' }))?.field).toBe('payByTime');
  });
});
