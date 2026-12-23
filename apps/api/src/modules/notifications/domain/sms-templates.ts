import type { Locale } from '@prisma/client';

/**
 * Phase 2 bootstrap templates for critical SMS (OTP + security alerts).
 * Phase 5 moves all templates to `notification_templates` (versioned, am/en).
 * Amharic SMS are UCS-2 encoded: keep under 70 characters per segment where possible.
 */
export type CriticalTemplateKey =
  | 'OTP_CODE'
  | 'ALREADY_REGISTERED'
  | 'SECURITY_NEW_DEVICE'
  | 'SECURITY_ACCOUNT_LOCKED'
  | 'SECURITY_PIN_CHANGED'
  | 'SECURITY_SESSION_REUSE'
  | 'SECURITY_PHONE_CHANGED'
  | 'SECURITY_PAYOUT_ACCOUNT_ADDED'
  | 'INVITATION_DIRECT'
  | 'PROXY_CONSENT_REQUEST'
  | 'PROXY_ACTIVE';

type Vars = Record<string, string>;

type Localised = { en: (v: Vars) => string; am: (v: Vars) => string; om: (v: Vars) => string };

/** Afaan Oromo texts are drafts awaiting a native speaker's review. */
const TEMPLATES: Record<CriticalTemplateKey, Localised> = {
  OTP_CODE: {
    en: (v) =>
      `Digital Ekub code: ${v.code}. Valid ${v.minutes} min. Never share it; we will never call you for it.`,
    am: (v) => `የDigital Ekub ኮድ፦ ${v.code}። ለ${v.minutes} ደቂቃ ያገለግላል። ለማንም አያጋሩ።`,
    om: (v) => `Koodii Digital Ekub: ${v.code}. Daqiiqaa ${v.minutes}f hojjeta. Nama kamiifuu hin qoodin.`,
  },
  ALREADY_REGISTERED: {
    en: () =>
      'Someone tried to register this number on Digital Ekub. You already have an account; sign in instead.',
    am: () => 'ይህ ቁጥር በDigital Ekub ቀድሞ ተመዝግቧል። እባክዎ ይግቡ።',
    om: () => 'Namni tokko lakkoofsa kana Digital Ekub irratti galmeessuu yaale. Herrega qabdu; seenaa.',
  },
  SECURITY_NEW_DEVICE: {
    en: () =>
      'Digital Ekub: your account was signed in on a new device. If this was not you, contact support now.',
    am: () => 'Digital Ekub፦ መለያዎ በአዲስ መሳሪያ ተከፍቷል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
    om: () =>
      'Digital Ekub: herregni keessan meeshaa haaraa irratti banameera. Isin yoo hin taane, amma deeggarsa qunnamaa.',
  },
  SECURITY_ACCOUNT_LOCKED: {
    en: () => 'Digital Ekub: too many wrong PIN attempts. Your account is temporarily locked.',
    am: () => 'Digital Ekub፦ ብዙ የተሳሳቱ ሙከራዎች። መለያዎ ለጊዜው ተቆልፏል።',
    om: () => "Digital Ekub: yaaliin PIN dogoggoraa baay'ateera. Herregni keessan yeroof cufameera.",
  },
  SECURITY_PIN_CHANGED: {
    en: () =>
      'Digital Ekub: your PIN was changed and all sessions were signed out. Not you? Contact support.',
    am: () => 'Digital Ekub፦ ፒንዎ ተቀይሯል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
    om: () =>
      'Digital Ekub: PIN keessan jijjiirameera, seensonni hundi cufamaniiru. Isin yoo hin taane, deeggarsa qunnamaa.',
  },
  SECURITY_SESSION_REUSE: {
    en: () =>
      'Digital Ekub: we signed you out after suspicious session activity. Sign in again with your PIN.',
    am: () => 'Digital Ekub፦ አጠራጣሪ እንቅስቃሴ ስለታየ ወጥተዋል። እንደገና ይግቡ።',
    om: () =>
      "Digital Ekub: sochii shakkisiisaa waan argineef isin baasneerra. PIN keessaniin irra deebi'aa seenaa.",
  },
  SECURITY_PHONE_CHANGED: {
    en: () =>
      'Digital Ekub: a request was made to move your account to a new phone number. Not you? Contact support now.',
    am: () => 'Digital Ekub፦ መለያዎን ወደ አዲስ ስልክ ቁጥር ለማዛወር ተጠይቋል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
    om: () =>
      'Digital Ekub: herrega keessan gara lakkoofsa haaraatti jijjiiruuf gaafatameera. Isin yoo hin taane, amma deeggarsa qunnamaa.',
  },
  SECURITY_PAYOUT_ACCOUNT_ADDED: {
    en: () =>
      'Digital Ekub: a new payout account was added. It can receive payouts after a waiting period. Not you? Contact support.',
    am: () => 'Digital Ekub፦ አዲስ የክፍያ መቀበያ ሂሳብ ተጨምሯል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
    om: () =>
      'Digital Ekub: herregni maallaqa fudhatu haaraan dabalameera. Isin yoo hin taane, deeggarsa qunnamaa.',
  },
  PROXY_CONSENT_REQUEST: {
    en: (v) =>
      `Digital Ekub: ${v.name} (${v.phone}) asks to manage your Ekub payments for you. If you agree, give them the code in the next message. If not, ignore it.`,
    am: (v) =>
      `Digital Ekub፦ ${v.name} (${v.phone}) የእቁብ ክፍያዎን በእርስዎ ስም ለማስተዳደር ጠይቀዋል። ከተስማሙ በሚቀጥለው መልእክት ያለውን ኮድ ይስጧቸው። ካልተስማሙ ይተዉት።`,
    om: (v) =>
      `Digital Ekub: ${v.name} (${v.phone}) kaffaltii Ekub keessanii isiniif bulchuuf gaafataniiru. Yoo walii galtan, koodii ergaa itti aanu keessa jiru kennaafii. Yoo hin taane, dhiisaa.`,
  },
  PROXY_ACTIVE: {
    en: (v) =>
      `Digital Ekub: ${v.name} now manages your Ekub payments for you. Payouts still go only to your own account. To stop this, call support.`,
    am: (v) =>
      `Digital Ekub፦ ${v.name} አሁን የእቁብ ክፍያዎን በእርስዎ ስም ያስተዳድራሉ። የሚከፈልዎ ገንዘብ ወደ ራስዎ ሂሳብ ብቻ ይገባል። ለማቆም ድጋፍ ይደውሉ።`,
    om: (v) =>
      `Digital Ekub: ${v.name} amma kaffaltii Ekub keessanii isiniif bulchu. Maallaqni isinii kaffalamu herrega keessan qofatti gala. Dhaabsisuuf deeggarsa bilbilaa.`,
  },
  INVITATION_DIRECT: {
    en: (v) => `${v.organizer} invited you to the Ekub "${v.group}" on Digital Ekub: ${v.link}`,
    am: (v) => `${v.organizer} ወደ እቁብ "${v.group}" ጋብዞዎታል፦ ${v.link}`,
    om: (v) => `${v.organizer} Ekub "${v.group}" Digital Ekub irratti isin affeereera: ${v.link}`,
  },
};

export function renderCriticalSms(key: CriticalTemplateKey, locale: Locale, vars: Vars = {}): string {
  const t = TEMPLATES[key];
  return t[locale](vars);
}
