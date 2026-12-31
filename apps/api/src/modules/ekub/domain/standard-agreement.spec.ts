import { agreementTranslations, standardAgreement } from './standard-agreement';

// The same sentences are checked in apps/web/tests/agreement-text.test.ts and
// apps/mobile/test/features/agreement_text_test.dart: the three must stay word for word alike.
const daily = {
  maxMembers: 10,
  contributionAmount: 500000n,
  frequency: 'DAILY' as const,
  deadlineOffsetDays: 0,
  deadlineLocalTime: '18:00',
  lateFeeType: 'NONE' as const,
  lateFeeAmount: null,
  lateFeeBasisPoints: null,
};
const weekly = {
  ...daily,
  frequency: 'WEEKLY' as const,
  deadlineOffsetDays: 2,
  lateFeeType: 'FIXED' as const,
  lateFeeAmount: 10000n,
};

export const EXPECTED = {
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
};

describe('the standard agreement text', () => {
  it('is written from the rules in English, Amharic and Afaan Oromo', () => {
    expect(standardAgreement(daily, 'en')).toBe(EXPECTED.dailyEn);
    expect(standardAgreement(daily, 'am')).toBe(EXPECTED.dailyAm);
    expect(standardAgreement(daily, 'om')).toBe(EXPECTED.dailyOm);
    expect(standardAgreement(weekly, 'en')).toBe(EXPECTED.weeklyEn);
    expect(standardAgreement(weekly, 'om')).toBe(EXPECTED.weeklyOm);
    expect(
      standardAgreement({ ...daily, lateFeeType: 'BASIS_POINTS', lateFeeBasisPoints: 250 }, 'en'),
    ).toMatch(/A late payment costs 2\.5% more\.$/);
  });

  it('is given in every language only when the organiser kept the standard text', () => {
    const kept = agreementTranslations({ ...daily, agreementText: EXPECTED.dailyAm, agreementLocale: 'am' });
    expect(kept).toEqual({ en: EXPECTED.dailyEn, am: EXPECTED.dailyAm, om: EXPECTED.dailyOm });
    expect(
      agreementTranslations({
        ...daily,
        agreementText: `${EXPECTED.dailyEn} We meet on Sundays.`,
        agreementLocale: 'en',
      }),
    ).toBeNull();
    // Text in English but marked Amharic is not the standard Amharic text.
    expect(
      agreementTranslations({ ...daily, agreementText: EXPECTED.dailyEn, agreementLocale: 'am' }),
    ).toBeNull();
  });
});
