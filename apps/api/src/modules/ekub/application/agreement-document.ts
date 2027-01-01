import type { AgreementSignature } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { PdfWriter } from '../../../common/pdf/pdf-writer';
import { payoutPerRound, RulesSpec } from '../domain/rules';
import { agreementTranslations } from '../domain/standard-agreement';

/**
 * The signed copy of an Ekub agreement: the rules in plain words, the member's promise, their
 * signature, and the codes that tie the paper to the sealed record. Written in the signer's own
 * language (English, Amharic or Afaan Oromo).
 */

export type DocLocale = 'en' | 'am' | 'om';

export function docLocale(locale: string | null | undefined): DocLocale {
  return locale === 'am' || locale === 'om' ? locale : 'en';
}

export interface FaceOnDocument {
  bytes: Buffer;
  /** Taken in the live face check. */
  live: boolean;
  approvedAt: Date | null;
}

interface Words {
  title: string;
  kind: string;
  subtitle: (version: number, date: string) => string;
  pays: string;
  pot: string;
  potNote: string;
  /** Several payments a round: the pot goes out after every k payments. */
  potAfter: (k: number) => string;
  length: string;
  rounds: (n: number) => string;
  from: (date: string) => string;
  per: Record<string, string>;
  birr: (amount: string) => string;
  sections: { rules: string; organizer: string; promise: string; signature: string; check: string };
  languages: Record<string, string>;
  translated: (language: string) => string;
  writtenIn: (language: string) => string;
  labels: {
    members: string;
    due: string;
    lateAfter: string;
    lateFee: string;
    missed: string;
    payout: string;
    order: string;
    collect: string;
    short: string;
    leaving: string;
    payTo: string;
    perRound: string;
  };
  members: (n: number) => string;
  due: (days: number, time: string) => string;
  /** Several payments a round: each payment's own due day. */
  duePayment: (days: number, time: string) => string;
  perRound: (k: number) => string;
  grace: (hours: number) => string;
  feeNone: string;
  feeFixed: (amount: string) => string;
  feePercent: (percent: string) => string;
  missed: (days: number) => string;
  payout: (days: number) => string;
  order: Record<string, string>;
  collect: Record<string, string>;
  short: Record<string, string>;
  leaving: string;
  promise: string;
  signedBy: string;
  idDoc: string;
  signedOn: string;
  sms: string;
  device: string;
  idValue: (doc: string, number: string | null) => string;
  noId: string;
  at: (day: string, time: string) => string;
  smsValue: (date: string, phone: string | null) => string;
  signedLine: (date: string) => string;
  faceLive: (date: string | null) => string;
  faceId: (date: string | null) => string;
  noFace: string;
  noPhoto: string;
  docs: Record<string, string>;
  checkIntro: string;
  reference: [string, string];
  fingerprint: [string, string];
  network: [string, string];
  footer: (group: string) => string;
  page: (i: number, n: number) => string;
  app: string;
  on: (browser: string, system: string) => string;
}

const EN: Words = {
  title: 'Ekub agreement',
  kind: 'Signed copy',
  subtitle: (v, d) => `Rules version ${v}, signed on ${d}`,
  pays: 'Each member pays',
  pot: "Each round's pot",
  potNote: 'paid to one member each round',
  potAfter: (k) => `paid to one member after every ${k} payments`,
  length: 'Length',
  rounds: (n) => (n === 1 ? '1 round' : `${n} rounds`),
  from: (d) => `starting ${d}`,
  per: { DAILY: 'every day', WEEKLY: 'every week', BIWEEKLY: 'every two weeks', MONTHLY: 'every month' },
  birr: (a) => `${a} birr`,
  languages: { en: 'English', am: 'Amharic', om: 'Afaan Oromo' },
  translated: (l) => `The organiser chose ${l}. This is the same agreement in your language.`,
  writtenIn: (l) => `Written by the organiser in ${l}.`,
  sections: {
    rules: 'The rules everyone agreed to',
    organizer: 'What every member accepts',
    promise: 'The promise',
    signature: 'Signature',
    check: 'How to check this copy',
  },
  labels: {
    members: 'Members',
    due: 'Payment due',
    lateAfter: 'Late after',
    lateFee: 'Late fee',
    missed: 'Missed payment',
    payout: 'Pot paid out',
    order: 'Who gets the pot when',
    collect: 'Where payments go',
    short: 'If a round is short',
    leaving: 'Leaving',
    payTo: 'Account for payments',
    perRound: 'Payments a round',
  },
  members: (n) => `Up to ${n}`,
  due: (d, t) =>
    d <= 0
      ? `The day each round opens, by ${t} (Addis Ababa time)`
      : d === 1
        ? `The day after each round opens, by ${t} (Addis Ababa time)`
        : `${d} days after each round opens, by ${t} (Addis Ababa time)`,
  duePayment: (d, t) =>
    d <= 0
      ? `The day each payment opens, by ${t} (Addis Ababa time)`
      : d === 1
        ? `The day after each payment opens, by ${t} (Addis Ababa time)`
        : `${d} days after each payment opens, by ${t} (Addis Ababa time)`,
  perRound: (k) => `${k} payments, each with its own due day; the pot goes out after the last`,
  grace: (h) =>
    h <= 0
      ? 'As soon as the deadline passes'
      : h === 1
        ? '1 hour after the deadline'
        : `${h} hours after the deadline`,
  feeNone: 'None',
  feeFixed: (a) => `${a} for each late payment`,
  feePercent: (p) => `${p}% of the late payment`,
  missed: (d) =>
    d <= 0
      ? 'A payment still unpaid when it becomes late counts as missed'
      : d === 1
        ? 'A payment still unpaid 1 day after it becomes late counts as missed'
        : `A payment still unpaid ${d} days after it becomes late counts as missed`,
  payout: (d) =>
    d <= 0
      ? 'On the last day to pay on time'
      : d === 1
        ? 'The day after the last day to pay on time'
        : `${d} days after the last day to pay on time`,
  order: {
    PREDETERMINED_ROTATION: 'In the order members joined',
    ORGANIZER_MANAGED: 'The organiser sets the order',
    MEMBER_AGREED: 'An order the members agree on together',
    RANDOM_DRAW: 'Drawn at random each round, in the open',
  },
  collect: {
    RECIPIENT_DIRECT: "Paid straight to whoever's turn it is",
    ORGANIZER: 'Collected by the organiser, who pays out each round',
    PLATFORM: "Paid into this Ekub's wallet in the Digital Ekub app",
    COMPANY: 'Run by Digital Ekub: members pay Digital Ekub, which pays out each round',
  },
  short: {
    BLOCK_UNTIL_SETTLED: 'The pot waits until everyone has paid',
    PAY_PRO_RATA_WITH_CONSENT: 'What came in is paid out, if the members agree',
    ORGANIZER_GUARANTEE: 'The organiser covers the gap',
  },
  leaving: 'Members cannot leave once the Ekub has started',
  promise:
    'I agree to pay every contribution on time until this Ekub ends, also after I receive the pot, and I accept the payout order set by these rules.',
  signedBy: 'Signed by',
  idDoc: 'ID document',
  signedOn: 'Signed on',
  sms: 'Confirmed with SMS code',
  device: 'Device',
  idValue: (doc, n) => (n ? `${doc}, number ${n}` : doc),
  noId: 'No approved ID check when this was signed',
  at: (day, time) => `${day}, ${time} (Addis Ababa time)`,
  smsValue: (d, p) => (p ? `${d}, sent to ${p}` : d),
  signedLine: (d) => `Signed on ${d}`,
  faceLive: (d) => `Face photo from the live face check${d ? `, approved on ${d}` : ''}.`,
  faceId: (d) => `Face photo from the ID check${d ? `, approved on ${d}` : ''}.`,
  noFace: 'No approved ID check with a face photo when this was signed.',
  noPhoto: 'No verified face photo',
  docs: {
    FAYDA_NATIONAL_ID: 'Fayda national ID',
    KEBELE_ID: 'Kebele ID',
    PASSPORT: 'Passport',
    DRIVING_LICENSE: 'Driving licence',
  },
  checkIntro:
    'These codes tie this paper to the sealed record Digital Ekub keeps. If anyone changes the rules or this file, they stop matching.',
  reference: ['Reference', 'Give this to Digital Ekub support to find the record.'],
  fingerprint: [
    'Agreement fingerprint (SHA-256)',
    'Made from the exact rules that were signed. Different rules give a different code.',
  ],
  network: [
    'Network (keyed hash)',
    'A coded trace of the internet connection used to sign. It cannot be turned back into an address.',
  ],
  footer: (g) => `Digital Ekub signed copy: ${g}`,
  page: (i, n) => `Page ${i} of ${n}`,
  app: 'Digital Ekub app',
  on: (b, s) => (s ? `${b} on ${s}` : b),
};

const AM: Words = {
  title: 'የዕቁብ ስምምነት',
  kind: 'የተፈረመ ቅጂ',
  subtitle: (v, d) => `የደንብ ስሪት ${v}፣ የተፈረመው ${d}`,
  pays: 'እያንዳንዱ አባል የሚከፍለው',
  pot: 'የእያንዳንዱ ዙር ገንዘብ',
  potNote: 'በየዙሩ ለአንድ አባል ይከፈላል',
  potAfter: (k) => `በየ${k} ክፍያዎች በኋላ ለአንድ አባል ይከፈላል`,
  length: 'የዙሮች ብዛት',
  rounds: (n) => `${n} ዙር`,
  from: (d) => `ከ${d} ጀምሮ`,
  per: { DAILY: 'በየቀኑ', WEEKLY: 'በየሳምንቱ', BIWEEKLY: 'በየሁለት ሳምንቱ', MONTHLY: 'በየወሩ' },
  birr: (a) => `${a} ብር`,
  languages: { en: 'እንግሊዝኛ', am: 'አማርኛ', om: 'አፋን ኦሮሞ' },
  translated: (l) => `አደራጁ ${l}ን መርጧል። ይህ በቋንቋዎ የተጻፈው ያው ስምምነት ነው።`,
  writtenIn: (l) => `አደራጁ በ${l} የጻፈው።`,
  sections: {
    rules: 'ሁሉም የተስማሙባቸው ደንቦች',
    organizer: 'እያንዳንዱ አባል የሚቀበለው',
    promise: 'ቃል ኪዳን',
    signature: 'ፊርማ',
    check: 'ይህን ቅጂ እንዴት ማረጋገጥ ይቻላል',
  },
  labels: {
    members: 'አባላት',
    due: 'የክፍያ ቀነ ገደብ',
    lateAfter: 'ከዚህ በኋላ ዘግይቷል',
    lateFee: 'የዘገየ ክፍያ ቅጣት',
    missed: 'ያልተከፈለ ክፍያ',
    payout: 'የዙሩ ገንዘብ የሚከፈልበት',
    order: 'ዙሩ ለማን መቼ እንደሚደርስ',
    collect: 'ክፍያዎች የሚሄዱበት',
    short: 'ዙሩ ከጎደለ',
    leaving: 'መውጣት',
    payTo: 'የክፍያ ሂሳብ',
    perRound: 'በአንድ ዙር ያሉ ክፍያዎች',
  },
  members: (n) => `እስከ ${n}`,
  due: (d, t) =>
    d <= 0
      ? `ዙሩ በሚከፈትበት ቀን፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`
      : d === 1
        ? `ዙሩ ከተከፈተ በማግስቱ፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`
        : `ዙሩ ከተከፈተ ከ${d} ቀን በኋላ፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`,
  duePayment: (d, t) =>
    d <= 0
      ? `ክፍያው በሚከፈትበት ቀን፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`
      : d === 1
        ? `ክፍያው ከተከፈተ በማግስቱ፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`
        : `ክፍያው ከተከፈተ ከ${d} ቀን በኋላ፣ እስከ ${t} (የአዲስ አበባ ሰዓት)`,
  perRound: (k) => `${k} ክፍያዎች፣ እያንዳንዱ የራሱ ቀነ ገደብ አለው፤ ገንዘቡ ከመጨረሻው ክፍያ በኋላ ይከፈላል`,
  grace: (h) => (h <= 0 ? 'ቀነ ገደቡ እንዳለፈ ወዲያውኑ' : `ከቀነ ገደቡ ${h} ሰዓት በኋላ`),
  feeNone: 'የለም',
  feeFixed: (a) => `ለእያንዳንዱ የዘገየ ክፍያ ${a}`,
  feePercent: (p) => `ከዘገየው ክፍያ ${p}%`,
  missed: (d) =>
    d <= 0 ? 'ክፍያው እንደዘገየ ወዲያውኑ እንዳልተከፈለ ይቆጠራል' : `ክፍያው ከዘገየ ከ${d} ቀን በኋላ ካልተከፈለ እንዳልተከፈለ ይቆጠራል`,
  payout: (d) =>
    d <= 0
      ? 'በሰዓቱ ለመክፈል በመጨረሻው ቀን'
      : d === 1
        ? 'በሰዓቱ ለመክፈል ከመጨረሻው ቀን በማግስቱ'
        : `በሰዓቱ ለመክፈል ከመጨረሻው ቀን ከ${d} ቀን በኋላ`,
  order: {
    PREDETERMINED_ROTATION: 'አባላት በተቀላቀሉበት ቅደም ተከተል',
    ORGANIZER_MANAGED: 'አደራጁ ቅደም ተከተሉን ይወስናል',
    MEMBER_AGREED: 'አባላቱ በጋራ በሚስማሙበት ቅደም ተከተል',
    RANDOM_DRAW: 'በየዙሩ በግልጽ በዕጣ',
  },
  collect: {
    RECIPIENT_DIRECT: 'በቀጥታ ተራው ለደረሰው ይከፈላል',
    ORGANIZER: 'በአደራጁ ይሰበሰባል፣ እሱም በየዙሩ ይከፍላል',
    PLATFORM: 'በዲጂታል ዕቁብ መተግበሪያ ውስጥ ወዳለው የዚህ ዕቁብ ቦርሳ ይከፈላል',
    COMPANY: 'በዲጂታል ዕቁብ የሚመራ፦ አባላት ለዲጂታል ዕቁብ ይከፍላሉ፣ እሱም በየዙሩ ይከፍላል',
  },
  short: {
    BLOCK_UNTIL_SETTLED: 'ሁሉም እስኪከፍል ድረስ ገንዘቡ ይጠብቃል',
    PAY_PRO_RATA_WITH_CONSENT: 'አባላት ከተስማሙ የተሰበሰበው ይከፈላል',
    ORGANIZER_GUARANTEE: 'ጉድለቱን አደራጁ ይሸፍናል',
  },
  leaving: 'ዕቁቡ ከተጀመረ በኋላ አባላት መውጣት አይችሉም',
  promise:
    'ይህ ዕቁብ እስኪያልቅ ድረስ፣ የራሴን ዙር ከተቀበልኩ በኋላም ጭምር፣ እያንዳንዱን መዋጮ በሰዓቱ ለመክፈል እስማማለሁ። በእነዚህ ደንቦች የተወሰነውን የዙር ቅደም ተከተልም እቀበላለሁ።',
  signedBy: 'ፈራሚ',
  idDoc: 'መታወቂያ',
  signedOn: 'የተፈረመበት',
  sms: 'በኤስኤምኤስ ኮድ የተረጋገጠ',
  device: 'መሣሪያ',
  idValue: (doc, n) => (n ? `${doc}፣ ቁጥር ${n}` : doc),
  noId: 'ሲፈረም የጸደቀ የመታወቂያ ማረጋገጫ አልነበረም',
  at: (day, time) => `${day}፣ ${time} (የአዲስ አበባ ሰዓት)`,
  smsValue: (d, p) => (p ? `${d}፣ ወደ ${p} ተልኳል` : d),
  signedLine: (d) => `የተፈረመው ${d}`,
  faceLive: (d) => `ፎቶው ከቀጥታ የፊት ማረጋገጫው ነው${d ? `፤ የጸደቀው ${d}` : ''}።`,
  faceId: (d) => `ፎቶው ከመታወቂያ ማረጋገጫው ነው${d ? `፤ የጸደቀው ${d}` : ''}።`,
  noFace: 'ሲፈረም ፎቶ ያለው የጸደቀ የመታወቂያ ማረጋገጫ አልነበረም።',
  noPhoto: 'የተረጋገጠ የፊት ፎቶ የለም',
  docs: {
    FAYDA_NATIONAL_ID: 'ፋይዳ ብሔራዊ መታወቂያ',
    KEBELE_ID: 'የቀበሌ መታወቂያ',
    PASSPORT: 'ፓስፖርት',
    DRIVING_LICENSE: 'መንጃ ፈቃድ',
  },
  checkIntro:
    'እነዚህ ኮዶች ይህን ወረቀት ዲጂታል ዕቁብ ከሚያስቀምጠው የታሸገ መዝገብ ጋር ያገናኙታል። ማንም ሰው ደንቦቹን ወይም ይህን ፋይል ቢቀይር አይጣጣሙም።',
  reference: ['መለያ ቁጥር', 'መዝገቡን ለማግኘት ይህን ለዲጂታል ዕቁብ ድጋፍ ይስጡ።'],
  fingerprint: ['የስምምነቱ አሻራ (SHA-256)', 'ከተፈረሙት ትክክለኛ ደንቦች የተሠራ ነው። ሌላ ደንብ ሌላ ኮድ ይሰጣል።'],
  network: ['አውታረ መረብ (በቁልፍ የተመሰጠረ)', 'ለመፈረም ያገለገለው የኢንተርኔት ግንኙነት የተመሰጠረ አሻራ ነው። ወደ አድራሻ መመለስ አይቻልም።'],
  footer: (g) => `የዲጂታል ዕቁብ የተፈረመ ቅጂ፦ ${g}`,
  page: (i, n) => `ገጽ ${i} ከ${n}`,
  app: 'የዲጂታል ዕቁብ መተግበሪያ',
  on: (b, s) => (s ? `${b} (${s})` : b),
};

const OM: Words = {
  title: 'Waliigaltee Ekub',
  kind: 'Garagalcha mallatteeffame',
  subtitle: (v, d) => `Seerota, fooyya'iinsa ${v}; guyyaa ${d} mallatteeffame`,
  pays: 'Miseensi tokko kan kaffalu',
  pot: 'Maallaqa marsaa tokkoo',
  potNote: 'marsaa hundaan miseensa tokkoof kennama',
  potAfter: (k) => `kaffaltii ${k} booda miseensa tokkoof kennama`,
  length: 'Dheerina',
  rounds: (n) => `Marsaa ${n}`,
  from: (d) => `${d} irraa jalqabee`,
  per: { DAILY: 'guyyaa guyyaan', WEEKLY: 'torbaniin', BIWEEKLY: 'torban lamaan', MONTHLY: "ji'aan" },
  birr: (a) => `qarshii ${a}`,
  languages: { en: 'Afaan Ingiliffaa', am: 'Afaan Amaaraa', om: 'Afaan Oromoo' },
  translated: (l) => `Qindeessaan ${l} filate. Kun waliigaltee wahuma afaan keetiin.`,
  writtenIn: (l) => `Qindeessaan ${l}n barreesse.`,
  sections: {
    rules: 'Seerota namni hundi irratti waliigale',
    organizer: 'Kan miseensi hundi fudhatu',
    promise: 'Waadaa',
    signature: 'Mallattoo',
    check: 'Garagalcha kana akkamitti mirkaneessuu',
  },
  labels: {
    members: 'Miseensota',
    due: 'Guyyaa dhumaa kaffaltii',
    lateAfter: 'Kana booda turtii',
    lateFee: 'Adabbii tursiisuu',
    missed: 'Kaffaltii hafe',
    payout: 'Maallaqni marsaa yoom kennama',
    order: 'Eenyuu yoom fudhata',
    collect: 'Kaffaltiin eessa deema',
    short: "Yoo marsaan hir'ate",
    leaving: "Ba'uu",
    payTo: 'Herrega kaffaltii',
    perRound: 'Kaffaltii marsaa tokkoo',
  },
  members: (n) => `Hanga ${n}`,
  due: (d, t) =>
    d <= 0
      ? `Guyyaa marsaan banamu, hanga ${t}tti (sa'aatii Finfinnee)`
      : d === 1
        ? `Guyyaa marsaan banamee booda jiru, hanga ${t}tti (sa'aatii Finfinnee)`
        : `Marsaan erga banamee guyyaa ${d} booda, hanga ${t}tti (sa'aatii Finfinnee)`,
  duePayment: (d, t) =>
    d <= 0
      ? `Guyyaa kaffaltiin banamu, hanga ${t}tti (sa'aatii Finfinnee)`
      : d === 1
        ? `Guyyaa kaffaltiin banamee booda jiru, hanga ${t}tti (sa'aatii Finfinnee)`
        : `Kaffaltiin erga banamee guyyaa ${d} booda, hanga ${t}tti (sa'aatii Finfinnee)`,
  perRound: (k) =>
    `Kaffaltii ${k}, tokkoon tokkoon guyyaa dhumaa mataa isaa qaba; maallaqni kaffaltii isa dhumaa booda kennama`,
  grace: (h) => (h <= 0 ? 'Akkuma guyyaan dhumaa darbeen' : `Guyyaa dhumaa booda sa'aatii ${h}`),
  feeNone: 'Hin jiru',
  feeFixed: (a) => `Kaffaltii tursiifame tokkoon tokkoon ${a}`,
  feePercent: (p) => `Kaffaltii tursiifame irraa ${p}%`,
  missed: (d) =>
    d <= 0
      ? "Kaffaltiin yeroo tursiifamu hin kaffalamne akka hafetti lakkaa'ama"
      : `Kaffaltiin erga tursiifamee guyyaa ${d} booda hin kaffalamne akka hafetti lakkaa'ama`,
  payout: (d) =>
    d <= 0
      ? 'Guyyaa dhumaa yeroon kaffaluu'
      : d === 1
        ? 'Guyyaa dhumaa yeroon kaffaluu booda guyyaa tokko'
        : `Guyyaa dhumaa yeroon kaffaluu booda guyyaa ${d}`,
  order: {
    PREDETERMINED_ROTATION: 'Tartiiba miseensotni itti makamaniin',
    ORGANIZER_MANAGED: 'Qindeessaan tartiiba murteessa',
    MEMBER_AGREED: 'Tartiiba miseensotni waliin irratti waliigalan',
    RANDOM_DRAW: 'Marsaa hundaan ifatti carraan',
  },
  collect: {
    RECIPIENT_DIRECT: "Kallattiin nama carraan isaa ta'eef kaffalama",
    ORGANIZER: 'Qindeessaan walitti qaba, marsaa hundaan kenna',
    PLATFORM: 'Gara waaleetii Ekub kanaa app Digital Ekub keessa jiruutti kaffalama',
    COMPANY:
      "Digital Ekub'n kan geggeeffamu: miseensonni Digital Ekub'f kaffalu, innis marsaa hundaan kaffala",
  },
  short: {
    BLOCK_UNTIL_SETTLED: 'Maallaqni hanga namni hundi kaffalutti eega',
    PAY_PRO_RATA_WITH_CONSENT: 'Yoo miseensotni waliigalan, kan gale ni kennama',
    ORGANIZER_GUARANTEE: "Qindeessaan hir'ina guuta",
  },
  leaving: "Erga Ekubiin jalqabee booda miseensonni ba'uu hin danda'an",
  promise:
    "Hanga Ekubiin kun xumuramutti, erga maallaqa marsaa koo fudhadhee boodas, kaffaltii hunda yeroon kaffaluuf waliigaleera. Tartiiba kaffaltii seerota kanaan murtaa'es nan fudhadha.",
  signedBy: 'Kan mallatteesse',
  idDoc: 'Waraqaa eenyummaa',
  signedOn: 'Kan mallatteeffame',
  sms: "Koodii SMS'n kan mirkanaa'e",
  device: 'Meeshaa',
  idValue: (doc, n) => (n ? `${doc}, lakkoofsa ${n}` : doc),
  noId: "Yeroo mallatteeffame mirkaneessi eenyummaa raggaa'e hin turre",
  at: (day, time) => `${day}, ${time} (sa'aatii Finfinnee)`,
  smsValue: (d, p) => (p ? `${d}, gara ${p} ergame` : d),
  signedLine: (d) => `${d} mallatteeffame`,
  faceLive: (d) => `Suuraan mirkaneessa fuulaa kallattii irraa${d ? `; ${d} raggaa'e` : ''}.`,
  faceId: (d) => `Suuraan mirkaneessa eenyummaa irraa${d ? `; ${d} raggaa'e` : ''}.`,
  noFace: 'Yeroo mallatteeffame mirkaneessi eenyummaa suuraa qabu hin turre.',
  noPhoto: "Suuraan fuulaa mirkanaa'e hin jiru",
  docs: {
    FAYDA_NATIONAL_ID: 'Waraqaa eenyummaa biyyaalessaa Fayda',
    KEBELE_ID: 'Waraqaa eenyummaa gandaa',
    PASSPORT: 'Paaspoortii',
    DRIVING_LICENSE: 'Hayyama konkolaachisummaa',
  },
  checkIntro:
    'Koodiiwwan kunneen waraqaa kana galmee chaappeffame Digital Ekub qabatu wajjin walqabsiisu. Namni seerota ykn faayilii kana yoo jijjiire, walsimuu dhiisu.',
  reference: ['Lakkoofsa galmee', "Galmee argachuuf kana gargaarsa Digital Ekub'f kenni."],
  fingerprint: [
    'Mallattoo waliigaltee (SHA-256)',
    'Seerota sirrii mallatteeffaman irraa hojjetame. Seerri biraa koodii biraa kenna.',
  ],
  network: [
    'Neetworkii (hash furtuu qabu)',
    "Mallattoo koodii qunnamtii interneetii ittiin mallatteeffameeti. Gara teessootti deebi'uu hin danda'u.",
  ],
  footer: (g) => `Garagalcha mallatteeffame Digital Ekub: ${g}`,
  page: (i, n) => `Fuula ${i} / ${n}`,
  app: 'App Digital Ekub',
  on: (b, s) => (s ? `${b}, ${s} irratti` : b),
};

const WORDS: Record<DocLocale, Words> = { en: EN, am: AM, om: OM };

const DATE_LOCALE: Record<DocLocale, string> = { en: 'en-GB', am: 'am', om: 'om' };

/** "5,000 birr", or "5,000.50 birr" when there are santim. */
export function birr(santim: bigint, locale: DocLocale): string {
  const [whole, cents] = Money.ofSantim(santim).toDecimalString().split('.');
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return WORDS[locale].birr(cents && cents !== '00' ? `${grouped}.${cents}` : grouped);
}

/** The calendar day in Addis Ababa, written out: "1 January 2027". */
export function longDay(d: Date | string, locale: DocLocale): string {
  const date =
    typeof d === 'string' ? new Date(`${d.slice(0, 10)}T12:00:00Z`) : new Date(d.getTime() + 3 * 3600_000);
  try {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** The day and the Addis Ababa clock time: "31 December 2026, 14:05 (Addis Ababa time)". */
export function longMoment(d: Date, locale: DocLocale): string {
  const time = new Date(d.getTime() + 3 * 3600_000).toISOString().slice(11, 16);
  return WORDS[locale].at(longDay(d, locale), time);
}

/** "Chrome on Android" from a browser's user agent; the app for the phone app's own client. */
export function deviceName(userAgent: string, locale: DocLocale): string {
  const w = WORDS[locale];
  if (/^Dart\//.test(userAgent) || /DigitalEkub/i.test(userAgent)) return w.app;
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone/.test(userAgent)
      ? 'iPhone'
      : /iPad/.test(userAgent)
        ? 'iPad'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(userAgent)
            ? 'Mac'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : '';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\/|Opera/.test(userAgent)
      ? 'Opera'
      : /SamsungBrowser/.test(userAgent)
        ? 'Samsung Internet'
        : /Firefox\//.test(userAgent)
          ? 'Firefox'
          : /Chrome\//.test(userAgent)
            ? 'Chrome'
            : /Safari\//.test(userAgent)
              ? 'Safari'
              : '';
  if (!browser && !system) return userAgent.slice(0, 60);
  return browser ? w.on(browser, system) : system;
}

function percent(basisPoints: number): string {
  return String(Math.round(basisPoints) / 100);
}

/** The rules in plain words, label then value, in the order they are printed. */
export function agreementTerms(spec: RulesSpec, locale: DocLocale): [string, string][] {
  const w = WORDS[locale];
  const l = w.labels;
  const fee =
    spec.lateFeeType === 'FIXED' && spec.lateFeeAmount
      ? w.feeFixed(birr(spec.lateFeeAmount, locale))
      : spec.lateFeeType === 'BASIS_POINTS' && spec.lateFeeBasisPoints
        ? w.feePercent(percent(spec.lateFeeBasisPoints))
        : w.feeNone;
  const k = spec.paymentsPerRound ?? 1;
  const rows: [string, string][] = [
    [l.members, w.members(spec.maxMembers)],
    ...(k > 1 ? ([[l.perRound, w.perRound(k)]] as [string, string][]) : []),
    [
      l.due,
      (k > 1 ? w.duePayment : w.due)(spec.deadlineOffsetDays, spec.deadlineLocalTime),
    ],
    [l.lateAfter, w.grace(spec.gracePeriodHours)],
    [l.lateFee, fee],
    [l.missed, w.missed(spec.defaultAfterDays)],
    [l.order, w.order[spec.payoutAllocationMethod] ?? spec.payoutAllocationMethod],
    [l.payout, w.payout(spec.payoutOffsetDays)],
    [l.collect, w.collect[spec.contributionCollector] ?? spec.contributionCollector],
  ];
  if (spec.payTo) {
    rows.push([
      l.payTo,
      [providerName(spec.payTo.providerCode), spec.payTo.accountName, spec.payTo.accountMasked]
        .filter(Boolean)
        .join(', '),
    ]);
  }
  rows.push([l.short, w.short[spec.shortfallPolicy] ?? spec.shortfallPolicy]);
  const exitNotes = spec.exitPolicy.notes?.trim();
  rows.push([l.leaving, exitNotes ? `${w.leaving}. ${exitNotes}` : w.leaving]);
  return rows;
}

function providerName(code: string): string {
  if (code.toUpperCase() === 'TELEBIRR') return 'telebirr';
  if (code.length <= 4) return code.toUpperCase();
  return code.charAt(0).toUpperCase() + code.slice(1).toLowerCase().replace(/_/g, ' ');
}

export async function agreementPdf(input: {
  signature: AgreementSignature;
  groupName: string;
  version: number;
  spec: RulesSpec;
  phoneMasked: string | null;
  signaturePng: Buffer;
  face: FaceOnDocument | null;
  locale: DocLocale;
}): Promise<Buffer> {
  const { signature: s, spec, locale } = input;
  const w = WORDS[locale];
  const pdf = await PdfWriter.create({
    title: `${w.title}: ${input.groupName}`,
    subject: `${w.signedBy}: ${s.signerName}`,
    chrome: { footer: w.footer(input.groupName), page: w.page },
  });

  pdf.masthead('Digital Ekub', w.kind);
  pdf.title(w.title);
  pdf.paragraph(input.groupName, { size: 15, bold: true, gap: 2 });
  pdf.paragraph(w.subtitle(input.version, longDay(s.signedAt, locale)), { muted: true, gap: 14 });

  pdf.summary([
    {
      label: w.pays,
      value: birr(spec.contributionAmount, locale),
      note: w.per[spec.frequency] ?? spec.frequency,
    },
    {
      label: w.pot,
      value: birr(payoutPerRound(spec).santim, locale),
      note: (spec.paymentsPerRound ?? 1) > 1 ? w.potAfter(spec.paymentsPerRound!) : w.potNote,
    },
    { label: w.length, value: w.rounds(spec.numberOfRounds), note: w.from(longDay(spec.startDate, locale)) },
  ]);

  pdf.section(w.sections.rules);
  for (const [label, value] of agreementTerms(spec, locale)) pdf.row(label, value);

  // The agreement text: in the signer's language when it is the standard one written from the
  // answers, else as the organiser wrote it, with the language it is in.
  const translations = agreementTranslations(spec);
  const text = (translations ? translations[locale] : spec.agreementText)?.trim();
  if (text) {
    pdf.section(w.sections.organizer);
    pdf.quote(text);
    const chosen = w.languages[spec.agreementLocale] ?? spec.agreementLocale;
    if (spec.agreementLocale !== locale)
      pdf.paragraph(translations ? w.translated(chosen) : w.writtenIn(chosen), { size: 9, muted: true });
  }

  pdf.section(w.sections.promise);
  pdf.paragraph(w.promise, { size: 10.5 });

  pdf.section(w.sections.signature, 170);
  const face = input.face;
  const approved = face?.approvedAt ? longDay(face.approvedAt, locale) : null;
  await pdf.signatureCard({
    photo: face?.bytes ?? null,
    signaturePng: input.signaturePng,
    name: s.signerName,
    date: w.signedLine(longDay(s.signedAt, locale)),
    caption: face ? (face.live ? w.faceLive(approved) : w.faceId(approved)) : w.noFace,
    noPhoto: w.noPhoto,
  });
  pdf.row(w.signedBy, s.signerName);
  pdf.row(
    w.idDoc,
    s.idDocumentType ? w.idValue(w.docs[s.idDocumentType] ?? s.idDocumentType, s.idNumberMasked) : w.noId,
  );
  pdf.row(w.signedOn, longMoment(s.signedAt, locale));
  pdf.row(w.sms, w.smsValue(longMoment(s.otpVerifiedAt, locale), input.phoneMasked));
  if (s.userAgent) pdf.row(w.device, deviceName(s.userAgent, locale));

  pdf.section(w.sections.check);
  pdf.paragraph(w.checkIntro, { size: 9.5, muted: true, gap: 10 });
  pdf.codeRow(w.reference[0], s.id, w.reference[1]);
  pdf.codeRow(w.fingerprint[0], s.agreementHash, w.fingerprint[1]);
  if (s.ipHash) pdf.codeRow(w.network[0], s.ipHash.slice(0, 16), w.network[1]);
  return pdf.save();
}
