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
  | 'INVITATION_DIRECT';

type Vars = Record<string, string>;

type Localised = { en: (v: Vars) => string; am: (v: Vars) => string; om?: (v: Vars) => string };

/** Afaan Oromo texts are drafts awaiting a native speaker's review; others fall back to English. */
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
  },
  SECURITY_NEW_DEVICE: {
    en: () =>
      'Digital Ekub: your account was signed in on a new device. If this was not you, contact support now.',
    am: () => 'Digital Ekub፦ መለያዎ በአዲስ መሳሪያ ተከፍቷል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
  },
  SECURITY_ACCOUNT_LOCKED: {
    en: () => 'Digital Ekub: too many wrong PIN attempts. Your account is temporarily locked.',
    am: () => 'Digital Ekub፦ ብዙ የተሳሳቱ ሙከራዎች። መለያዎ ለጊዜው ተቆልፏል።',
  },
  SECURITY_PIN_CHANGED: {
    en: () =>
      'Digital Ekub: your PIN was changed and all sessions were signed out. Not you? Contact support.',
    am: () => 'Digital Ekub፦ ፒንዎ ተቀይሯል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
  },
  SECURITY_SESSION_REUSE: {
    en: () =>
      'Digital Ekub: we signed you out after suspicious session activity. Sign in again with your PIN.',
    am: () => 'Digital Ekub፦ አጠራጣሪ እንቅስቃሴ ስለታየ ወጥተዋል። እንደገና ይግቡ።',
  },
  SECURITY_PHONE_CHANGED: {
    en: () =>
      'Digital Ekub: a request was made to move your account to a new phone number. Not you? Contact support now.',
    am: () => 'Digital Ekub፦ መለያዎን ወደ አዲስ ስልክ ቁጥር ለማዛወር ተጠይቋል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
  },
  SECURITY_PAYOUT_ACCOUNT_ADDED: {
    en: () =>
      'Digital Ekub: a new payout account was added. It can receive payouts after a waiting period. Not you? Contact support.',
    am: () => 'Digital Ekub፦ አዲስ የክፍያ መቀበያ ሂሳብ ተጨምሯል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
  },
  INVITATION_DIRECT: {
    en: (v) => `${v.organizer} invited you to the Ekub "${v.group}" on Digital Ekub: ${v.link}`,
    am: (v) => `${v.organizer} ወደ እቁብ "${v.group}" ጋብዞዎታል፦ ${v.link}`,
  },
};

export function renderCriticalSms(key: CriticalTemplateKey, locale: Locale, vars: Vars = {}): string {
  const t = TEMPLATES[key];
  return ((locale === 'om' ? t.om : t[locale]) ?? t.en)(vars);
}
