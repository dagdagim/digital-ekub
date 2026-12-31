import { Money } from '../../../common/money/money';
import type { RulesSpec } from './rules';

/**
 * The agreement the create form writes from the organiser's answers, in each language. The web
 * site and the app write the very same words (their tests hold the same sentences), so an
 * agreement the organiser did not change is recognised here and members can read it in their
 * own language. An agreement the organiser wrote or changed is shown as they wrote it.
 */

export const AGREEMENT_LOCALES = ['en', 'am', 'om'] as const;
export type AgreementLocale = (typeof AGREEMENT_LOCALES)[number];

type Inputs = Pick<
  RulesSpec,
  | 'maxMembers'
  | 'contributionAmount'
  | 'frequency'
  | 'deadlineOffsetDays'
  | 'deadlineLocalTime'
  | 'lateFeeType'
  | 'lateFeeAmount'
  | 'lateFeeBasisPoints'
>;

const EVERY: Record<AgreementLocale, Record<string, string>> = {
  en: { DAILY: 'every day', WEEKLY: 'every week', BIWEEKLY: 'every two weeks', MONTHLY: 'every month' },
  am: { DAILY: 'በየቀኑ', WEEKLY: 'በየሳምንቱ', BIWEEKLY: 'በየሁለት ሳምንቱ', MONTHLY: 'በየወሩ' },
  om: { DAILY: 'guyyaa guyyaan', WEEKLY: 'torbaniin', BIWEEKLY: 'torban lamaan', MONTHLY: "ji'aan" },
};

/** "5,000", or "5,000.50" when there are santim. */
function grouped(santim: bigint): string {
  const [whole, cents] = Money.ofSantim(santim).toDecimalString().split('.');
  const w = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return cents && cents !== '00' ? `${w}.${cents}` : w;
}

export function standardAgreement(r: Inputs, locale: AgreementLocale): string {
  const members = r.maxMembers;
  const sum = grouped(r.contributionAmount);
  const days = r.deadlineOffsetDays;
  const time = r.deadlineLocalTime;
  const every = EVERY[locale][r.frequency] ?? EVERY[locale].MONTHLY;
  const fixed = r.lateFeeType === 'FIXED' && r.lateFeeAmount ? grouped(r.lateFeeAmount) : null;
  const percent =
    r.lateFeeType === 'BASIS_POINTS' && r.lateFeeBasisPoints ? String(r.lateFeeBasisPoints / 100) : null;
  switch (locale) {
    case 'am': {
      const when = days === 0 ? `ዙሩ በሚጀምርበት ቀን እስከ ${time} ድረስ` : `ዙሩ ከጀመረ በ${days} ቀን ውስጥ እስከ ${time} ድረስ`;
      const fee = fixed
        ? ` ዘግይቶ የሚከፈል ክፍያ ተጨማሪ ${fixed} ብር ያስከፍላል።`
        : percent
          ? ` ዘግይቶ የሚከፈል ክፍያ ተጨማሪ ${percent}% ያስከፍላል።`
          : '';
      return (
        `ይህ ዕቁብ ${members} አባላት አሉት። እያንዳንዱ አባል ${sum} ብር ${every} ይከፍላል፤ ${when}። ` +
        'በየዙሩ አንድ አባል ሙሉውን ገንዘብ በተስማማንበት ቅደም ተከተል ይወስዳል፤ እያንዳንዱ አባል አንድ ጊዜ ይወስዳል። ' +
        `ገንዘቡን የወሰደ አባል እስከ መጨረሻው ዙር መክፈሉን ይቀጥላል።${fee}`
      );
    }
    case 'om': {
      const when =
        days === 0
          ? `guyyaa marsaan jalqabu hanga sa'aatii ${time}tti`
          : `marsaan erga jalqabee guyyaa ${days} keessatti, hanga sa'aatii ${time}tti`;
      const fee = fixed
        ? ` Kaffaltiin yeroon hin kaffalamne qarshii ${fixed} dabalataan kaffalchiisa.`
        : percent
          ? ` Kaffaltiin yeroon hin kaffalamne ${percent}% dabalataan kaffalchiisa.`
          : '';
      return (
        `Ekubiin kun miseensota ${members} qaba. Miseensi tokko tokkoon qarshii ${sum} ${every} kaffala; ${when}. ` +
        'Marsaa hundatti miseensi tokko maallaqa guutuu tartiiba irratti waliigalleen fudhata; miseensi hundi al tokko fudhata. ' +
        `Miseensi maallaqa fudhate hanga marsaa dhumaatti kaffaluu itti fufa.${fee}`
      );
    }
    default: {
      const when =
        days === 0
          ? `by ${time} on the day the round starts`
          : `by ${time}, ${days} ${days === 1 ? 'day' : 'days'} after the round starts`;
      const fee = fixed
        ? ` A late payment costs ${fixed} birr more.`
        : percent
          ? ` A late payment costs ${percent}% more.`
          : '';
      return (
        `This Ekub has ${members} members. Each member pays ${sum} birr ${every}, ${when}. ` +
        'Each round one member receives the whole pot, in the agreed order, and every member receives it once. ' +
        `A member who has received the pot keeps paying until the last round.${fee}`
      );
    }
  }
}

/**
 * The agreement in every language when it is the standard text the form wrote (the organiser
 * left it unchanged); null when the organiser wrote their own.
 */
export function agreementTranslations(
  spec: Inputs & Pick<RulesSpec, 'agreementText' | 'agreementLocale'>,
): Record<AgreementLocale, string> | null {
  const locale = spec.agreementLocale as AgreementLocale;
  if (!AGREEMENT_LOCALES.includes(locale)) return null;
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  if (norm(spec.agreementText) !== norm(standardAgreement(spec, locale))) return null;
  return {
    en: standardAgreement(spec, 'en'),
    am: standardAgreement(spec, 'am'),
    om: standardAgreement(spec, 'om'),
  };
}
