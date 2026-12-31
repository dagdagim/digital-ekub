import { createHash } from 'node:crypto';
import type { FeeRate } from '../../../common/domain/platform-fees';

/**
 * The terms an organizer accepts before running an Ekub through the company account (members pay
 * Digital Ekub, which pays each pot out). The clauses live here, in every app language, so the
 * apps show exactly what is hashed and recorded on acceptance. Changing a clause means a new
 * VERSION; changing the commission (a new PAYOUT_SERVICE_FEE schedule) changes the hash. Either
 * way every organizer accepts again before their next such Ekub.
 *
 * Organizers whose members pay them, or each round's winner, accept nothing here: they need a
 * paid subscription instead (groups.service).
 */
export const ORGANIZER_AGREEMENT_VERSION = '2026-12-31';

export type AgreementLocale = 'en' | 'am' | 'om';
export const AGREEMENT_LOCALES: readonly AgreementLocale[] = ['en', 'am', 'om'];

export interface AgreementText {
  title: string;
  clauses: string[];
}

/** The commission as people read it: "2.5%", "2.5% plus 10 birr", with any floor and cap. */
export function commissionWords(rate: FeeRate | null, locale: AgreementLocale): string | null {
  if (!rate) return null;
  const bps = rate.basisPoints ?? 0;
  const fixed = rate.fixedAmount ? BigInt(rate.fixedAmount) : 0n;
  if (bps === 0 && fixed === 0n) return null;
  const birr = (santim: string | bigint) => {
    const v = BigInt(santim);
    const whole = (v / 100n).toLocaleString('en-US');
    const cents = v % 100n;
    const n = cents === 0n ? whole : `${whole}.${cents.toString().padStart(2, '0')}`;
    return locale === 'am' ? `${n} ብር` : locale === 'om' ? `qarshii ${n}` : `${n} birr`;
  };
  const percent = `${percentOf(bps)}%`;
  const plus = { en: 'plus', am: 'እና', om: 'fi' }[locale];
  let words = bps > 0 && fixed > 0n ? `${percent} ${plus} ${birr(fixed)}` : bps > 0 ? percent : birr(fixed);
  const parts: string[] = [];
  if (rate.minAmount)
    parts.push({ en: 'at least', am: 'ቢያንስ', om: 'yoo xiqqaate' }[locale] + ' ' + birr(rate.minAmount));
  if (rate.maxAmount)
    parts.push({ en: 'at most', am: 'ቢበዛ', om: 'yoo baay’ate' }[locale] + ' ' + birr(rate.maxAmount));
  if (parts.length) words += ` (${parts.join(', ')})`;
  return words;
}

/** 250 → "2.5", 1000 → "10", 125 → "1.25". */
export function percentOf(basisPoints: number): string {
  const whole = Math.trunc(basisPoints / 100);
  const rest = basisPoints % 100;
  if (rest === 0) return String(whole);
  return `${whole}.${String(rest).padStart(2, '0').replace(/0$/, '')}`;
}

export function agreementText(rate: FeeRate | null, locale: AgreementLocale): AgreementText {
  const c = commissionWords(rate, locale);
  switch (locale) {
    case 'am':
      return {
        title: 'ዕቁብን በዲጂታል እቁብ ሂሳብ በኩል ለማስኬድ የሚያስፈልጉ ውሎች',
        clauses: [
          'አባላት ወደ ዲጂታል እቁብ ሂሳብ ይከፍላሉ፤ ዲጂታል እቁብም በየዙሩ ዕቁቡን ተራው ለደረሰው አባል ይከፍላል።',
          c
            ? `ለዚህ አገልግሎት ዲጂታል እቁብ ከእያንዳንዱ ዙር ዕቁብ ${c} ይይዛል፤ ቀሪውን ተራው የደረሰው አባል ይቀበላል።`
            : 'ዲጂታል እቁብ ለአሁኑ ምንም ኮሚሽን አይወስድም። ይህ ከተቀየረ፣ ቀጣዩን ዕቁብ ከመክፈትዎ በፊት አዲሱን መጠን እንዲቀበሉ ይጠየቃሉ።',
          'መጠኑ ዕቁቡን ሲከፍቱ በደንቦቹ ውስጥ ይጻፋል፤ አባላት ከመቀላቀላቸው በፊት ያዩታል፣ በኋላ የሚደረግ ለውጥም በተጀመረ ዕቁብ ላይ አይተገበርም።',
          'ዕቁብዎን በታማኝነት ያስኬዳሉ፦ አባላትን ይጋብዛሉ፣ ደንቦቹን ያስረዳሉ፣ የዘገዩ ክፍያዎችንም በመተግበሪያው ይከታተላሉ። አባላት ከመተግበሪያው ውጭ ለእርስዎ እንዲከፍሉ ፈጽሞ አይጠይቁም።',
          'ደንቦቹ ከተጣሱ ወይም የአባላት ገንዘብ አደጋ ላይ ከወደቀ ዲጂታል እቁብ ዕቁቡን ወይም የማደራጀት መብትዎን ሊያግድ ይችላል።',
          'በዚህ መንገድ ለሚካሄድ ዕቁብ ደንበኝነት (subscription) አያስፈልግም።',
        ],
      };
    case 'om':
      return {
        title: 'Haalawwan Ekub karaa herrega Digital Ekub geggeessuuf',
        clauses: [
          'Miseensonni herrega Digital Ekub-tti kaffalu; Digital Ekub immoo marsaa tokkoon tokkoon qarshii miseensa yeroon isaa gaheef kaffala.',
          c
            ? `Tajaajila kanaaf Digital Ekub qarshii marsaa tokkoon tokkoo irraa ${c} ni qabata; kan hafe miseensi yeroon isaa gahe ni fudhata.`
            : 'Digital Ekub amma komishinii tokkollee hin fudhatu. Kun yoo jijjiirame, Ekub kee itti aanu banuu dura gatii haaraa akka fudhattu ni gaafatamta.',
          'Gatiin kun yeroo Ekub bantu seerota isaa keessatti barreeffama; miseensonni osoo hin makamin dura ni argu, jijjiiramni booda dhufu immoo Ekub jalqabame irratti hin hojjetu.',
          'Ekub kee amanamummaan geggeessita: miseensota ni afeerta, seerota ni ibsita, kaffaltii tursiifame appii keessatti ni hordofta. Miseensonni appii alatti siif akka kaffalan gonkumaa hin gaafattu.',
          'Seerotni yoo cabsaman ykn maallaqni miseensotaa balaa keessa yoo gale, Digital Ekub Ekub sana ykn mirga kee qindeessuu dhaabuu danda’a.',
          'Ekub haala kanaan geggeeffamuuf subscription hin barbaachisu.',
        ],
      };
    default:
      return {
        title: 'Terms for running an Ekub through the Digital Ekub account',
        clauses: [
          "Members pay into Digital Ekub's account, and Digital Ekub pays each round's pot to the member whose turn it is.",
          c
            ? `For this, Digital Ekub keeps ${c} of each round's pot. The member whose turn it is receives the rest.`
            : 'Digital Ekub keeps no commission for now. If that changes, you will be asked to accept the new rate before your next Ekub.',
          "The rate is written into an Ekub's rules when you create it, so members see it before they join, and a later change never applies to an Ekub that has already started.",
          'You run your Ekub honestly: you invite members, explain the rules and follow up late payments in the app. You never ask members to pay you outside the app.',
          "Digital Ekub may suspend an Ekub, or your right to organise, if the rules are broken or members' money is at risk.",
          'Ekubs run this way need no subscription.',
        ],
      };
  }
}

/**
 * One hash over the version, the rate and every language's text, so it identifies the terms
 * whichever language the organizer read them in.
 */
export function organizerAgreementHash(rate: FeeRate | null): string {
  const body = JSON.stringify({
    version: ORGANIZER_AGREEMENT_VERSION,
    basisPoints: rate?.basisPoints ?? 0,
    fixedAmount: rate?.fixedAmount ?? null,
    minAmount: rate?.minAmount ?? null,
    maxAmount: rate?.maxAmount ?? null,
    text: AGREEMENT_LOCALES.map((l) => agreementText(rate, l)),
  });
  return createHash('sha256').update(body).digest('hex');
}
