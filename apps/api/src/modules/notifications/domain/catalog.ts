import type { Locale, NotificationChannel } from '@prisma/client';

/**
 * Notification categories (docs/12 §5.1). SECURITY is always delivered on every channel of its
 * template; PAYMENT SMS cannot be disabled; MARKETING is opt-in and off by default.
 */
export const CATEGORIES = ['SECURITY', 'PAYMENT', 'ROUND', 'GROUP', 'MARKETING'] as const;
export type NotificationCategory = (typeof CATEGORIES)[number];

/**
 * Amharic and English are required; Afaan Oromo is added template by template and falls back to
 * English until a reviewed translation exists (see textFor).
 */
type Text = { en: string; am: string; om: string };

/** The text in the user's language, or English where no Oromo text exists yet. */
export function textFor(text: Text, locale: Locale): string {
  return text[locale];
}

export interface TemplateDef {
  category: NotificationCategory;
  /** Channels this template is sent on, before preferences. IN_APP is the inbox row. */
  channels: NotificationChannel[];
  /** Variables every render must supply. Values are non-sensitive (no PINs, codes, full phones). */
  vars: readonly string[];
  title: Text;
  body: Text;
  /** SMS text, required when channels include SMS. Amharic SMS is UCS-2: keep it short. */
  sms?: Text;
}

const PUSH_INBOX: NotificationChannel[] = ['PUSH', 'IN_APP'];
const ALL: NotificationChannel[] = ['PUSH', 'SMS', 'IN_APP'];
/** Also to the Telegram bot, for people who linked it: reminders, draws, payments, payouts. */
const PUSH_INBOX_TG: NotificationChannel[] = ['PUSH', 'IN_APP', 'TELEGRAM'];
const ALL_TG: NotificationChannel[] = ['PUSH', 'SMS', 'IN_APP', 'TELEGRAM'];

/**
 * v1 templates. Seeded into `notification_templates` (version 1); a newer active row in the table
 * overrides the text without a deploy. Placeholders are `{name}`; see render().
 */
export const TEMPLATES = {
  // ------------------------------------------------------------------ security (push + inbox;
  // the SMS for these goes through the critical queue in the same transaction as the event)
  SECURITY_NEW_DEVICE: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: { en: 'New sign-in', am: 'አዲስ መግቢያ', om: 'Seensa haaraa' },
    body: {
      en: 'Your account was signed in on a new device. Not you? Contact support now.',
      am: 'መለያዎ በአዲስ መሳሪያ ተከፍቷል። እርስዎ ካልሆኑ ድጋፍ ያግኙ።',
      om: 'Herregni keessan meeshaa haaraa irratti banameera. Isin yoo hin taane, amma deeggarsa qunnamaa.',
    },
  },
  SECURITY_ACCOUNT_LOCKED: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: { en: 'Account locked', am: 'መለያ ተቆልፏል', om: 'Herregni cufameera' },
    body: {
      en: 'Too many wrong PIN attempts. Your account is temporarily locked.',
      am: 'ብዙ የተሳሳቱ ሙከራዎች። መለያዎ ለጊዜው ተቆልፏል።',
      om: "Yaaliin PIN dogoggoraa baay'ateera. Herregni keessan yeroof cufameera.",
    },
  },
  SECURITY_PIN_CHANGED: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: { en: 'PIN changed', am: 'ፒን ተቀይሯል', om: 'PIN jijjiirameera' },
    body: {
      en: 'Your PIN was changed and other sessions were signed out.',
      am: 'ፒንዎ ተቀይሯል፤ ሌሎች ክፍለ ጊዜዎች ተዘግተዋል።',
      om: 'PIN keessan jijjiirameera; seensonni biroo hundi cufamaniiru.',
    },
  },
  SECURITY_SESSION_REUSE: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: { en: 'Signed out for safety', am: 'ለደህንነት ወጥተዋል', om: "Nageenyaaf ba'ameera" },
    body: {
      en: 'We signed you out after suspicious session activity.',
      am: 'አጠራጣሪ እንቅስቃሴ ስለታየ ከመለያዎ ወጥተዋል።',
      om: 'Sochii shakkisiisaa waan argineef herrega keessan irraa isin baasneerra.',
    },
  },
  SECURITY_PHONE_CHANGED: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: { en: 'Phone number change', am: 'የስልክ ቁጥር ለውጥ', om: 'Jijjiirraa lakkoofsa bilbilaa' },
    body: {
      en: 'A request was made to move your account to a new phone number.',
      am: 'መለያዎን ወደ አዲስ ስልክ ቁጥር ለማዛወር ተጠይቋል።',
      om: 'Herrega keessan gara lakkoofsa bilbilaa haaraatti jijjiiruuf gaaffiin dhiyaateera.',
    },
  },
  SECURITY_PAYOUT_ACCOUNT_ADDED: {
    category: 'SECURITY',
    channels: PUSH_INBOX,
    vars: [],
    title: {
      en: 'Payout account added',
      am: 'የክፍያ መቀበያ ሂሳብ ተጨምሯል',
      om: 'Herregni maallaqa fudhatu dabalame',
    },
    body: {
      en: 'A new payout account was added. It can receive payouts after a waiting period.',
      am: 'አዲስ የክፍያ መቀበያ ሂሳብ ተጨምሯል፤ ከጥበቃ ጊዜ በኋላ ይሰራል።',
      om: "Herregni maallaqa fudhatu haaraan dabalameera. Yeroo eegumsaa booda maallaqa fudhachuu danda'a.",
    },
  },
  KYC_APPROVED: {
    category: 'SECURITY',
    channels: ALL,
    vars: [],
    title: { en: 'Verification approved', am: 'ማረጋገጫ ጸድቋል', om: 'Mirkaneessi raggaasifameera' },
    body: {
      en: 'Your identity verification was approved.',
      am: 'የማንነት ማረጋገጫዎ ጸድቋል።',
      om: 'Mirkaneessi eenyummaa keessanii raggaasifameera.',
    },
    sms: {
      en: 'Digital Ekub: your identity verification was approved.',
      am: 'Digital Ekub፦ የማንነት ማረጋገጫዎ ጸድቋል።',
      om: 'Digital Ekub: mirkaneessi eenyummaa keessanii raggaasifameera.',
    },
  },
  KYC_REJECTED: {
    category: 'SECURITY',
    channels: ALL,
    vars: [],
    title: { en: 'Verification not approved', am: 'ማረጋገጫ አልጸደቀም', om: 'Mirkaneessi hin raggaasifamne' },
    body: {
      en: 'Your identity verification was not approved. Open the app for details.',
      am: 'የማንነት ማረጋገጫዎ አልጸደቀም። ዝርዝሩን በመተግበሪያው ይመልከቱ።',
      om: "Mirkaneessi eenyummaa keessanii hin raggaasifamne. Bal'ina isaa appii keessatti ilaalaa.",
    },
    sms: {
      en: 'Digital Ekub: your verification was not approved. Open the app for details.',
      am: 'Digital Ekub፦ ማረጋገጫዎ አልጸደቀም። መተግበሪያውን ይመልከቱ።',
      om: "Digital Ekub: mirkaneessi keessan hin raggaasifamne. Bal'inaaf appii banaa.",
    },
  },
  KYC_INFO_REQUESTED: {
    category: 'SECURITY',
    channels: ALL,
    vars: [],
    title: { en: 'More information needed', am: 'ተጨማሪ መረጃ ያስፈልጋል', om: 'Odeeffannoon dabalataa barbaachisa' },
    body: {
      en: 'We need more information to verify your identity.',
      am: 'ማንነትዎን ለማረጋገጥ ተጨማሪ መረጃ ያስፈልጋል።',
      om: 'Eenyummaa keessan mirkaneessuuf odeeffannoo dabalataa nu barbaachisa.',
    },
    sms: {
      en: 'Digital Ekub: we need more information to verify you. Open the app.',
      am: 'Digital Ekub፦ ተጨማሪ መረጃ ያስፈልጋል። መተግበሪያውን ይክፈቱ።',
      om: 'Digital Ekub: isin mirkaneessuuf odeeffannoo dabalataa barbaanna. Appii banaa.',
    },
  },

  // ------------------------------------------------------------------ group and membership
  APPLICATION_RECEIVED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'New application', am: 'አዲስ ማመልከቻ', om: 'Iyyannoo haaraa' },
    body: {
      en: 'Someone applied to join {groupName}.',
      am: 'አንድ ሰው {groupName}ን ለመቀላቀል አመልክቷል።',
      om: 'Namni tokko {groupName} keessatti makamuuf iyyateera.',
    },
  },
  APPLICATION_APPROVED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Application approved', am: 'ማመልከቻ ጸድቋል', om: 'Iyyannoon fudhatameera' },
    body: {
      en: 'You were accepted into {groupName}.',
      am: 'ወደ {groupName} ተቀባይነት አግኝተዋል።',
      om: '{groupName} keessatti fudhatamtaniittu.',
    },
  },
  APPLICATION_REJECTED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Application not accepted', am: 'ማመልከቻ አልተቀበለም', om: 'Iyyannoon hin fudhatamne' },
    body: {
      en: 'Your application to {groupName} was not accepted.',
      am: 'ወደ {groupName} ያቀረቡት ማመልከቻ አልተቀበለም።',
      om: 'Iyyannoon keessan {groupName}f godhame hin fudhatamne.',
    },
  },
  APPLICATION_WAITLISTED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'You are on the waitlist', am: 'በተጠባባቂ ዝርዝር ላይ ነዎት', om: 'Tarree eegumsaa irra jirtu' },
    body: {
      en: '{groupName} is full. You are on the waitlist.',
      am: '{groupName} ሞልቷል። በተጠባባቂ ዝርዝር ላይ ነዎት።',
      om: '{groupName} guuteera. Tarree eegumsaa irra jirtu.',
    },
  },
  WAITLIST_OFFER: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'A place opened up', am: 'ቦታ ተገኝቷል', om: 'Iddoon banameera' },
    body: {
      en: 'A place opened in {groupName}. Respond in the app.',
      am: 'በ{groupName} ቦታ ተገኝቷል።',
      om: '{groupName} keessatti iddoon tokko banameera. Appii keessatti deebii kennaa.',
    },
  },
  RULE_CHANGE_PROPOSED: {
    category: 'GROUP',
    channels: ALL,
    vars: ['groupName'],
    title: { en: 'Rule change proposed', am: 'የደንብ ለውጥ ቀርቧል', om: 'Jijjiirraan seeraa yaadameera' },
    body: {
      en: 'A rule change was proposed in {groupName}. Review it and respond.',
      am: 'በ{groupName} የደንብ ለውጥ ቀርቧል። ይመልከቱና ምላሽ ይስጡ።',
      om: '{groupName} keessatti jijjiirraan seeraa yaadameera. Ilaalaatii deebii kennaa.',
    },
    sms: {
      en: 'Digital Ekub: a rule change was proposed in {groupName}. Respond in the app.',
      am: 'Digital Ekub፦ በ{groupName} የደንብ ለውጥ ቀርቧል።',
      om: 'Digital Ekub: {groupName} keessatti jijjiirraan seeraa yaadameera. Appii keessatti deebii kennaa.',
    },
  },
  RULE_CHANGE_APPLIED: {
    category: 'GROUP',
    channels: ALL,
    vars: ['groupName'],
    title: { en: 'Rules updated', am: 'ደንቦች ተሻሽለዋል', om: 'Seerotni haaromaniiru' },
    body: {
      en: 'The rules of {groupName} changed for upcoming rounds.',
      am: 'የ{groupName} ደንቦች ለሚቀጥሉት ዙሮች ተሻሽለዋል።',
      om: 'Seerotni {groupName} marsaalee itti aananiif jijjiiramaniiru.',
    },
    sms: {
      en: 'Digital Ekub: the rules of {groupName} changed for upcoming rounds.',
      am: 'Digital Ekub፦ የ{groupName} ደንቦች ተሻሽለዋል።',
      om: 'Digital Ekub: seerotni {groupName} marsaalee itti aananiif jijjiiramaniiru.',
    },
  },
  GROUP_ACTIVATED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Ekub started', am: 'እቁብ ተጀምሯል', om: 'Ekubni jalqabeera' },
    body: {
      en: '{groupName} is now active.',
      am: '{groupName} ተጀምሯል።',
      om: '{groupName} amma hojii jalqabeera.',
    },
  },
  GROUP_SUSPENDED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Ekub suspended', am: 'እቁብ ታግዷል', om: 'Ekubni dhaabbateera' },
    body: {
      en: '{groupName} was suspended. Payments and payouts are on hold.',
      am: '{groupName} ታግዷል። ክፍያዎች ለጊዜው ቆመዋል።',
      om: '{groupName} yeroof dhaabbateera. Kaffaltii fi maallaqni kennamu eeggachaa jiru.',
    },
  },
  GROUP_COMPLETED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Ekub completed', am: 'እቁብ ተጠናቋል', om: 'Ekubni xumurameera' },
    body: {
      en: 'Every round of {groupName} is complete.',
      am: 'የ{groupName} ሁሉም ዙሮች ተጠናቀዋል።',
      om: 'Marsaaleen {groupName} hundi xumuramaniiru.',
    },
  },
  GROUP_CANCELLED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Ekub cancelled', am: 'እቁብ ተሰርዟል', om: 'Ekubni haqameera' },
    body: {
      en: '{groupName} was cancelled before it started.',
      am: '{groupName} ከመጀመሩ በፊት ተሰርዟል።',
      om: '{groupName} osoo hin jalqabin haqameera.',
    },
  },
  ANNOUNCEMENT_POSTED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'New announcement', am: 'አዲስ ማስታወቂያ', om: 'Beeksisa haaraa' },
    body: {
      en: 'The organizer of {groupName} posted an announcement.',
      am: 'የ{groupName} አደራጅ ማስታወቂያ ለጥፏል።',
      om: 'Qindeessaan {groupName} beeksisa maxxanseera.',
    },
  },

  // ------------------------------------------------------------------ rounds and contributions
  ROUND_OPENED: {
    category: 'ROUND',
    channels: PUSH_INBOX_TG,
    vars: ['groupName', 'roundNumber', 'amount', 'dueDate'],
    title: {
      en: 'Round {roundNumber} opened',
      am: 'ዙር {roundNumber} ተከፍቷል',
      om: 'Marsaan {roundNumber} banameera',
    },
    body: {
      en: '{groupName}: contribute {amount} by {dueDate}.',
      am: '{groupName}፦ {amount} እስከ {dueDate} ያዋጡ።',
      om: '{groupName}: hanga {dueDate}tti {amount} kaffalaa.',
    },
  },
  DRAW_HELD: {
    category: 'ROUND',
    channels: PUSH_INBOX_TG,
    vars: ['groupName', 'position'],
    title: { en: 'Turns drawn', am: 'ዕጣ ወጥቷል', om: 'Carraan baheera' },
    body: {
      en: '{groupName}: the draw is done. You receive the pot in round {position}. Anyone can check the draw in the app.',
      am: '{groupName}፦ ዕጣ ወጥቷል። ገንዘቡን በዙር {position} ይወስዳሉ። ዕጣውን በመተግበሪያው ማረጋገጥ ይቻላል።',
      om: '{groupName}: carraan baheera. Marsaa {position}ffaa irratti maallaqa fudhattu. Carraa appii keessatti mirkaneessuu dandeessu.',
    },
  },
  LIVE_DRAW_ANNOUNCED: {
    category: 'ROUND',
    channels: PUSH_INBOX_TG,
    vars: ['groupName', 'time'],
    title: { en: 'Live draw announced', am: 'የቀጥታ ዕጣ ተጠርቷል', om: 'Carraan kallattii beekameera' },
    body: {
      en: '{groupName}: the turns are drawn live on {time}. Open the app then and watch it with everyone.',
      am: '{groupName}፦ ተራዎች {time} ላይ በቀጥታ ይወጣሉ። በዚያ ሰዓት መተግበሪያውን ከፍተው ከሁሉም ጋር ይመልከቱ።',
      om: '{groupName}: carraan {time} irratti kallattiin baha. Yeroo sana appii banaatii hunda waliin ilaalaa.',
    },
  },
  LIVE_DRAW_HELD: {
    category: 'ROUND',
    channels: PUSH_INBOX_TG,
    vars: ['groupName'],
    title: { en: 'The live draw is on', am: 'የቀጥታ ዕጣው እየወጣ ነው', om: 'Carraan kallattii baha jira' },
    body: {
      en: '{groupName}: the turns are being drawn now. Open the app to watch and see your turn.',
      am: '{groupName}፦ ተራዎች አሁን እየወጡ ነው። ለመመልከትና ተራዎን ለማየት መተግበሪያውን ይክፈቱ።',
      om: '{groupName}: carraan amma baha jira. Ilaaluuf fi marsaa keessan arguuf appii banaa.',
    },
  },
  CHAT_MESSAGE: {
    category: 'GROUP',
    // Push only: a chat never sends SMS and never fills the inbox.
    channels: ['PUSH'],
    vars: ['groupName', 'author', 'preview'],
    title: { en: '{groupName}', am: '{groupName}', om: '{groupName}' },
    body: { en: '{author}: {preview}', am: '{author}፦ {preview}', om: '{author}: {preview}' },
  },
  GOAL_REACHED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'goalName', 'amount'],
    title: { en: 'Goal reached', am: 'ግብዎ ደርሷል', om: "Galmi keessan galma ga'eera" },
    body: {
      en: '{groupName}: you have saved {amount} for "{goalName}". Well done!',
      am: '{groupName}፦ ለ"{goalName}" {amount} ቆጥበዋል። እንኳን ደስ አለዎት!',
      om: '{groupName}: "{goalName}"f {amount} qusattaniittu. Baga gammaddan!',
    },
  },
  SWAP_REQUESTED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'fromPosition', 'toPosition'],
    title: { en: 'Swap turns?', am: 'ተራ መቀያየር?', om: 'Marsaa jijjiiruu?' },
    body: {
      en: '{groupName}: a member asks to take your turn {fromPosition} and give you turn {toPosition}. Agree or decline in the app.',
      am: '{groupName}፦ አንድ አባል ተራ {fromPosition}ዎን ወስዶ ተራ {toPosition} ሊሰጥዎ ይጠይቃል። በመተግበሪያው ይስማሙ ወይም ይከልክሉ።',
      om: '{groupName}: miseensi tokko marsaa keessan {fromPosition} fudhatee marsaa {toPosition} isiniif kennuu gaafata. Appii keessatti eeyyamaa ykn didaa.',
    },
  },
  SWAP_NEEDS_APPROVAL: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Swap waiting for you', am: 'ተራ መቀያየር ፈቃድዎን ይጠብቃል', om: 'Jijjiirraan isin eeggata' },
    body: {
      en: '{groupName}: two members agreed to swap turns. Approve or reject it.',
      am: '{groupName}፦ ሁለት አባላት ተራ ለመቀያየር ተስማምተዋል። ያጽድቁ ወይም ውድቅ ያድርጉ።',
      om: '{groupName}: miseensonni lama marsaa jijjiiruuf walii galan. Mirkaneessaa ykn didaa.',
    },
  },
  SWAP_APPROVED: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'firstPosition', 'secondPosition'],
    title: { en: 'Turns swapped', am: 'ተራዎች ተቀያይረዋል', om: 'Marsaan jijjiirame' },
    body: {
      en: '{groupName}: turns {firstPosition} and {secondPosition} were swapped. The new order is in the app.',
      am: '{groupName}፦ ተራ {firstPosition} እና {secondPosition} ተቀያይረዋል። አዲሱ ቅደም ተከተል በመተግበሪያው ላይ ነው።',
      om: '{groupName}: marsaan {firstPosition} fi {secondPosition} jijjiiramaniiru. Tartiibni haaraan appii keessa jira.',
    },
  },
  FEATURED_LISTING_ACTIVE: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'endsOn'],
    title: { en: 'Your Ekub is featured', am: 'እቁብዎ ጎልቶ ይታያል', om: 'Ekubni keessan ifatti mul’ata' },
    body: {
      en: 'Payment received. {groupName} is shown first on Discover until {endsOn}.',
      am: 'ክፍያው ደርሷል። {groupName} እስከ {endsOn} ድረስ በፍለጋ ገጹ ላይ ቀድሞ ይታያል።',
      om: 'Kaffaltiin nu ga’eera. {groupName} hanga {endsOn} tti Barbaadi irratti dursee mul’ata.',
    },
  },
  REFERRAL_REWARD: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['amount', 'count'],
    title: { en: 'You earned a reward', am: 'ሽልማት አግኝተዋል', om: 'Badhaasa argattaniittu' },
    body: {
      en: '{count} people joined an Ekub through you. {amount} ETB comes off your next plan.',
      am: '{count} ሰዎች በእርስዎ በኩል እቁብ ተቀላቅለዋል። {amount} ብር ከሚቀጥለው እቅድዎ ይቀነሳል።',
      om: 'Namoonni {count} isin keessaan Ekub galaniiru. Qarshiin {amount} karoora keessan itti aanu irraa hir’ata.',
    },
  },
  AGREEMENT_SIGNED_COPY: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Agreement signed', am: 'ስምምነቱ ተፈርሟል', om: 'Waliigalteen mallatteeffameera' },
    body: {
      en: 'You signed the {groupName} agreement. Your signed copy (PDF) is in the app.',
      am: 'የ{groupName}ን ስምምነት ፈርመዋል። የተፈረመው ቅጂ (PDF) በመተግበሪያው ውስጥ አለ።',
      om: 'Waliigaltee {groupName} mallatteessitaniittu. Garagalchi mallatteeffame (PDF) appii keessa jira.',
    },
  },
  AGREEMENT_SIGNED_BY_MEMBER: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'memberName'],
    title: { en: 'A member signed', am: 'አባል ፈርመዋል', om: 'Miseensi mallatteesse' },
    body: {
      en: '{memberName} signed the {groupName} agreement.',
      am: '{memberName} የ{groupName}ን ስምምነት ፈርመዋል።',
      om: '{memberName} waliigaltee {groupName} mallatteesseera.',
    },
  },
  TRANSFER_NOT_ACCEPTED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['amount', 'reason'],
    title: { en: 'Transfer not accepted', am: 'ዝውውሩ አልተቀበለም', om: 'Dabarsi hin fudhatamne' },
    body: {
      en: 'Your transfer of {amount} ETB to Digital Ekub was not accepted. Reason: {reason}. Check the details and send the proof again.',
      am: 'ወደ Digital Ekub የላኩት {amount} ብር አልተቀበለም። ምክንያት፦ {reason}። ዝርዝሩን አረጋግጠው ማስረጃውን እንደገና ይላኩ።',
      om: 'Dabarsi {amount} ETB Digital Ekub tti ergitan hin fudhatamne. Sababa: {reason}. Odeeffannoo mirkaneessaatii ragaa irra deebiin ergaa.',
    },
  },
  SWAP_NOT_DONE: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Swap not done', am: 'ተራ መቀያየሩ አልተሳካም', om: 'Jijjiirraan hin raawwatamne' },
    body: {
      en: '{groupName}: your turn swap was declined or not approved. Your turn stays the same.',
      am: '{groupName}፦ የጠየቁት ተራ መቀያየር ተቀባይነት አላገኘም። ተራዎ አልተቀየረም።',
      om: '{groupName}: gaaffiin jijjiirraa marsaa keessanii hin fudhatamne. Marsaan keessan hin jijjiiramne.',
    },
  },
  CONTRIBUTION_REMINDER_48H: {
    category: 'ROUND',
    channels: PUSH_INBOX,
    vars: ['groupName', 'amount', 'dueDate'],
    title: {
      en: 'Contribution due in 2 days',
      am: 'መዋጮ በ2 ቀን ውስጥ',
      om: 'Kaffaltiin guyyaa 2 keessatti barbaachisa',
    },
    body: {
      en: '{groupName}: {amount} is due {dueDate}.',
      am: '{groupName}፦ {amount} እስከ {dueDate}።',
      om: '{groupName}: {amount} hanga {dueDate}tti kaffalamuu qaba.',
    },
  },
  CONTRIBUTION_REMINDER_24H: {
    category: 'ROUND',
    channels: ALL_TG,
    vars: ['groupName', 'amount', 'dueDate'],
    title: { en: 'Contribution due tomorrow', am: 'መዋጮ ነገ ይጠበቃል', om: 'Kaffaltiin boru barbaachisa' },
    body: {
      en: '{groupName}: {amount} is due {dueDate}.',
      am: '{groupName}፦ {amount} እስከ {dueDate}።',
      om: '{groupName}: {amount} hanga {dueDate}tti kaffalamuu qaba.',
    },
    sms: {
      en: 'Digital Ekub: {groupName} contribution of {amount} is due {dueDate}.',
      am: 'Digital Ekub፦ የ{groupName} መዋጮ {amount} እስከ {dueDate}።',
      om: 'Digital Ekub: kaffaltiin {groupName} {amount} hanga {dueDate}tti kaffalamuu qaba.',
    },
  },
  CONTRIBUTION_REMINDER_2H: {
    category: 'ROUND',
    channels: PUSH_INBOX,
    vars: ['groupName', 'amount', 'dueDate'],
    title: { en: 'Contribution due soon', am: 'መዋጮ በቅርቡ ይጠበቃል', om: 'Kaffaltiin dhiyootti barbaachisa' },
    body: {
      en: '{groupName}: {amount} is due {dueDate}.',
      am: '{groupName}፦ {amount} እስከ {dueDate}።',
      om: '{groupName}: {amount} hanga {dueDate}tti kaffalamuu qaba.',
    },
  },
  CONTRIBUTION_DUE_TODAY: {
    category: 'ROUND',
    channels: PUSH_INBOX_TG,
    vars: ['groupName', 'amount', 'dueDate'],
    title: { en: 'Payment day today', am: 'ዛሬ የመክፈያ ቀን ነው', om: "Har'a guyyaa kaffaltii" },
    body: {
      en: '{groupName}: today is your payment day. Pay {amount} by {dueDate}.',
      am: '{groupName}፦ ዛሬ የመክፈያ ቀንዎ ነው። {amount} እስከ {dueDate} ይክፈሉ።',
      om: "{groupName}: har'a guyyaa kaffaltii keessanii ti. {amount} hanga {dueDate}tti kaffalaa.",
    },
  },
  EKUB_ENDING_SOON: {
    category: 'GROUP',
    channels: PUSH_INBOX,
    vars: ['groupName', 'endDate'],
    title: { en: 'Your Ekub is ending soon', am: 'እቁብዎ በቅርቡ ያበቃል', om: 'Iqqubni keessan dhiyootti xumurama' },
    body: {
      en: '{groupName} ends on {endDate}, when the last turn is paid out.',
      am: '{groupName} የመጨረሻው ዙር ሲከፈል {endDate} ያበቃል።',
      om: '{groupName} {endDate} irratti, yeroo marsaan dhumaa kaffalamu, xumurama.',
    },
  },
  PAYMENT_CONFIRMED: {
    category: 'PAYMENT',
    channels: ALL_TG,
    vars: ['groupName', 'amount'],
    title: { en: 'Contribution confirmed', am: 'መዋጮ ተረጋግጧል', om: "Kaffaltiin mirkanaa'eera" },
    body: {
      en: 'Your contribution of {amount} to {groupName} is confirmed.',
      am: 'ለ{groupName} ያዋጡት {amount} ተረጋግጧል።',
      om: "Kaffaltiin keessan {amount} {groupName}f godhame mirkanaa'eera.",
    },
    sms: {
      en: 'Digital Ekub: your {amount} contribution to {groupName} is confirmed.',
      am: 'Digital Ekub፦ ለ{groupName} {amount} ተረጋግጧል።',
      om: "Digital Ekub: kaffaltiin keessan {amount} {groupName}f mirkanaa'eera.",
    },
  },
  PAYMENT_FAILED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['groupName', 'amount'],
    title: { en: 'Payment failed', am: 'ክፍያ አልተሳካም', om: 'Kaffaltiin hin milkoofne' },
    body: {
      en: 'Your payment of {amount} to {groupName} did not go through. Please try again.',
      am: 'ለ{groupName} የከፈሉት {amount} አልተሳካም። እንደገና ይሞክሩ።',
      om: "Kaffaltiin keessan {amount} {groupName}f godhame hin milkoofne. Irra deebi'aa yaalaa.",
    },
    sms: {
      en: 'Digital Ekub: your {amount} payment to {groupName} failed. Please try again.',
      am: 'Digital Ekub፦ ለ{groupName} {amount} ክፍያ አልተሳካም።',
      om: "Digital Ekub: kaffaltiin keessan {amount} {groupName}f hin milkoofne. Irra deebi'aa yaalaa.",
    },
  },
  CONTRIBUTION_DENIED: {
    category: 'PAYMENT',
    channels: ALL_TG,
    vars: ['groupName', 'reason'],
    title: { en: 'Contribution not confirmed', am: 'መዋጮ አልተረጋገጠም', om: 'Kaffaltiin hin mirkanoofne' },
    body: {
      en: 'Your payment to {groupName} was not confirmed. Reason: {reason}. Pay again or open a dispute.',
      am: 'ለ{groupName} የከፈሉት አልተረጋገጠም። ምክንያት፦ {reason}። እንደገና ይክፈሉ ወይም ቅሬታ ያቅርቡ።',
      om: 'Kaffaltiin {groupName} hin mirkanoofne. Sababa: {reason}. Irra deebiin kaffalaa ykn komii dhiyeessaa.',
    },
    sms: {
      en: 'Digital Ekub: your {groupName} contribution was not confirmed. Open the app.',
      am: 'Digital Ekub፦ የ{groupName} መዋጮዎ አልተረጋገጠም።',
      om: 'Digital Ekub: kaffaltiin {groupName} keessan hin mirkanoofne. Appii banaa.',
    },
  },
  ATTESTATION_REQUESTED: {
    category: 'PAYMENT',
    channels: ALL_TG,
    vars: ['groupName'],
    title: { en: 'Please confirm a payment', am: 'እባክዎ ክፍያ ያረጋግጡ', om: 'Maaloo kaffaltii mirkaneessaa' },
    body: {
      en: 'A member of {groupName} recorded a cash or transfer payment. Confirm whether you received it.',
      am: 'የ{groupName} አባል ክፍያ መዝግቧል። መቀበልዎን ያረጋግጡ።',
      om: 'Miseensi {groupName} tokko kaffaltii maallaqaa ykn dabarsaa galmeesseera. Argachuu keessan mirkaneessaa.',
    },
    sms: {
      en: 'Digital Ekub: please confirm a payment recorded in {groupName}.',
      am: 'Digital Ekub፦ በ{groupName} የተመዘገበ ክፍያ ያረጋግጡ።',
      om: 'Digital Ekub: maaloo kaffaltii {groupName} keessatti galmeeffame mirkaneessaa.',
    },
  },
  ROUND_READY_FOR_PAYOUT: {
    category: 'ROUND',
    channels: ALL_TG,
    vars: ['groupName', 'roundNumber', 'amount', 'recipientName'],
    title: {
      en: 'Everyone has paid: hand over the pot',
      am: 'ሁሉም ከፍለዋል፦ ገንዘቡን ያስረክቡ',
      om: 'Namni hundi kaffaleera: maallaqa walitti qabame kenni',
    },
    body: {
      en: 'Every payment for {groupName} round {roundNumber} is in and confirmed. Hand the pot of {amount} to {recipientName} now, then record it in the app.',
      am: 'የ{groupName} ዙር {roundNumber} ክፍያዎች በሙሉ ገብተው ተረጋግጠዋል። {amount} ለ{recipientName} አሁን ያስረክቡ፣ ከዚያ በመተግበሪያው ይመዝግቡ።',
      om: "Kaffaltiin {groupName} marsaa {roundNumber} hundi galee mirkanaa'eera. Maallaqa {amount} amma {recipientName}f kenniitii appii keessatti galmeessi.",
    },
    sms: {
      en: 'Digital Ekub: everyone paid {groupName} round {roundNumber}. Hand {amount} to {recipientName} now.',
      am: 'Digital Ekub፦ የ{groupName} ዙር {roundNumber} ሁሉም ከፍለዋል። {amount} ለ{recipientName} አሁን ያስረክቡ።',
      om: 'Digital Ekub: {groupName} marsaa {roundNumber} namni hundi kaffaleera. {amount} amma {recipientName}f kenni.',
    },
  },
  OBLIGATION_OVERDUE: {
    category: 'ROUND',
    channels: ALL_TG,
    vars: ['groupName', 'amount'],
    title: { en: 'Contribution overdue', am: 'መዋጮ ዘግይቷል', om: 'Kaffaltiin yeroon darbeera' },
    body: {
      en: 'Your contribution to {groupName} is overdue. Amount now due: {amount}.',
      am: 'ለ{groupName} መዋጮዎ ዘግይቷል። የሚከፈል፦ {amount}።',
      om: 'Kaffaltiin keessan {groupName}f yeroo isaa darbeera. Amma kan kaffalamu: {amount}.',
    },
    sms: {
      en: 'Digital Ekub: your {groupName} contribution is overdue. Now due: {amount}.',
      am: 'Digital Ekub፦ የ{groupName} መዋጮ ዘግይቷል። {amount}።',
      om: 'Digital Ekub: kaffaltiin {groupName} yeroon darbeera. Amma: {amount}.',
    },
  },
  OBLIGATION_STILL_OVERDUE: {
    category: 'ROUND',
    channels: ALL,
    vars: ['groupName', 'amount', 'days'],
    title: {
      en: 'Contribution still unpaid',
      am: 'መዋጮ አሁንም አልተከፈለም',
      om: 'Kaffaltiin ammallee hin kaffalamne',
    },
    body: {
      en: 'Your {groupName} contribution is {days} days late. Pay {amount} now to keep your turn and trust score.',
      am: 'የ{groupName} መዋጮዎ {days} ቀን ዘግይቷል። ተራዎንና የእምነት ነጥብዎን ለመጠበቅ {amount} አሁን ይክፈሉ።',
      om: 'Kaffaltiin {groupName} guyyaa {days} turee jira. Marsaa fi qabxii amanamummaa keessan eeguuf amma {amount} kaffalaa.',
    },
    sms: {
      en: 'Digital Ekub: {groupName} payment is {days} days late. Pay {amount} now.',
      am: 'Digital Ekub፦ የ{groupName} ክፍያ {days} ቀን ዘግይቷል። {amount} ይክፈሉ።',
      om: 'Digital Ekub: kaffaltiin {groupName} guyyaa {days} ture. Amma {amount} kaffalaa.',
    },
  },
  OBLIGATION_DEFAULTED: {
    category: 'ROUND',
    channels: ALL,
    vars: ['groupName'],
    title: { en: 'Contribution in default', am: 'መዋጮ አልተከፈለም', om: 'Kaffaltiin hin raawwatamne' },
    body: {
      en: 'Your contribution to {groupName} was marked as defaulted. Contact the organizer.',
      am: 'ለ{groupName} መዋጮዎ እንዳልተከፈለ ተመዝግቧል። አደራጁን ያነጋግሩ።',
      om: 'Kaffaltiin keessan {groupName}f akka hin raawwatamneetti galmeeffameera. Qindeessaa qunnamaa.',
    },
    sms: {
      en: 'Digital Ekub: your {groupName} contribution is in default. Contact the organizer.',
      am: 'Digital Ekub፦ የ{groupName} መዋጮ አልተከፈለም።',
      om: 'Digital Ekub: kaffaltiin {groupName} hin raawwatamne. Qindeessaa qunnamaa.',
    },
  },
  ORGANIZER_MEMBER_OVERDUE: {
    category: 'ROUND',
    channels: PUSH_INBOX,
    vars: ['groupName', 'roundNumber'],
    title: { en: 'Overdue contributions', am: 'የዘገዩ መዋጮዎች', om: 'Kaffaltiiwwan yeroon darban' },
    body: {
      en: '{groupName}: some members are overdue in round {roundNumber}.',
      am: '{groupName}፦ በዙር {roundNumber} የዘገዩ አባላት አሉ።',
      om: '{groupName}: marsaa {roundNumber} keessatti miseensonni tokko tokko kaffaltii hin raawwanne.',
    },
  },

  // ------------------------------------------------------------------ payouts and refunds
  PAYOUT_REQUESTED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['groupName', 'amount'],
    title: { en: 'Payout requested', am: 'ክፍያ ተጠይቋል', om: 'Maallaqni gaafatameera' },
    body: {
      en: 'Your payout of {amount} from {groupName} was requested and is awaiting approval.',
      am: 'ከ{groupName} {amount} ክፍያዎ ተጠይቋል።',
      om: 'Maallaqni keessan {amount} {groupName} irraa gaafatamee raggaasifama eeggata.',
    },
  },
  PAYOUT_SENT: {
    category: 'PAYMENT',
    channels: ALL_TG,
    vars: ['groupName', 'amount'],
    title: { en: 'Payout sent', am: 'ክፍያ ተልኳል', om: 'Maallaqni ergameera' },
    body: {
      en: 'Your payout of {amount} from {groupName} was sent.',
      am: 'ከ{groupName} {amount} ተልኮልዎታል።',
      om: 'Maallaqni keessan {amount} {groupName} irraa ergameera.',
    },
    sms: {
      en: 'Digital Ekub: your {amount} payout from {groupName} was sent.',
      am: 'Digital Ekub፦ ከ{groupName} {amount} ተልኳል።',
      om: 'Digital Ekub: maallaqni keessan {amount} {groupName} irraa ergameera.',
    },
  },
  PAYOUT_CONFIRM_RECEIPT: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['groupName', 'amount'],
    title: { en: 'Did you receive your payout?', am: 'ክፍያውን ተቀብለዋል?', om: 'Maallaqa keessan argattanii?' },
    body: {
      en: 'The organizer of {groupName} says they paid you {amount}. Confirm in the app.',
      am: 'የ{groupName} አደራጅ {amount} እንደከፈለዎት ገልጿል። ያረጋግጡ።',
      om: 'Qindeessaan {groupName} {amount} isiniif kaffaluu isaa ibseera. Appii keessatti mirkaneessaa.',
    },
    sms: {
      en: 'Digital Ekub: confirm whether you received {amount} from {groupName}.',
      am: 'Digital Ekub፦ ከ{groupName} {amount} መቀበልዎን ያረጋግጡ።',
      om: 'Digital Ekub: {amount} {groupName} irraa argachuu keessan mirkaneessaa.',
    },
  },
  PAYOUT_CONFIRMED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['groupName', 'amount'],
    title: { en: 'Payout completed', am: 'ክፍያ ተጠናቋል', om: 'Maallaqni xumurameera' },
    body: {
      en: 'The {amount} payout from {groupName} is complete.',
      am: 'ከ{groupName} {amount} ክፍያ ተጠናቋል።',
      om: 'Maallaqni {amount} {groupName} irraa xumurameera.',
    },
    sms: {
      en: 'Digital Ekub: the {amount} payout from {groupName} is complete.',
      am: 'Digital Ekub፦ ከ{groupName} {amount} ተጠናቋል።',
      om: 'Digital Ekub: maallaqni {amount} {groupName} irraa xumurameera.',
    },
  },
  PAYOUT_FAILED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['groupName', 'amount'],
    title: { en: 'Payout failed', am: 'ክፍያ አልተሳካም', om: 'Ergaan maallaqaa hin milkoofne' },
    body: {
      en: 'The {amount} payout from {groupName} failed. The money is back in the pool.',
      am: 'ከ{groupName} {amount} ክፍያ አልተሳካም፤ ገንዘቡ ተመልሷል።',
      om: "Maallaqni {amount} {groupName} irraa hin ergamne. Maallaqni gara Ekubitti deebi'eera.",
    },
    sms: {
      en: 'Digital Ekub: the {amount} payout from {groupName} failed. Funds are safe.',
      am: 'Digital Ekub፦ ከ{groupName} {amount} ክፍያ አልተሳካም።',
      om: 'Digital Ekub: maallaqni {amount} {groupName} irraa hin ergamne. Maallaqni nagaa dha.',
    },
  },
  PAYOUT_REJECTED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Payout not approved', am: 'ክፍያ አልጸደቀም', om: 'Maallaqni hin raggaasifamne' },
    body: {
      en: 'A payout request in {groupName} was not approved.',
      am: 'በ{groupName} የክፍያ ጥያቄ አልጸደቀም።',
      om: 'Gaaffiin maallaqaa {groupName} keessatti hin raggaasifamne.',
    },
  },
  PAYOUT_UNDER_REVIEW: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['groupName'],
    title: { en: 'Payout under review', am: 'ክፍያ በግምገማ ላይ', om: 'Maallaqni ilaalamaa jira' },
    body: {
      en: 'A payout in {groupName} is being reviewed by our team.',
      am: 'በ{groupName} ክፍያ በግምገማ ላይ ነው።',
      om: 'Maallaqni {groupName} keessaa garee keenyaan ilaalamaa jira.',
    },
  },
  REFUND_COMPLETED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['amount'],
    title: { en: 'Refund sent', am: 'ተመላሽ ተልኳል', om: "Maallaqni deebi'eera" },
    body: {
      en: 'A refund of {amount} was sent to you.',
      am: '{amount} ተመላሽ ተልኮልዎታል።',
      om: "Maallaqni {amount} isiniif deebi'eera.",
    },
    sms: {
      en: 'Digital Ekub: a refund of {amount} was sent to you.',
      am: 'Digital Ekub፦ {amount} ተመላሽ ተልኳል።',
      om: "Digital Ekub: maallaqni {amount} isiniif deebi'eera.",
    },
  },

  // ------------------------------------------------------------------ disputes
  DISPUTE_OPENED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['reference'],
    title: { en: 'Dispute received', am: 'ቅሬታ ደርሷል', om: "Komiin nu ga'eera" },
    body: {
      en: 'We received your dispute {reference}.',
      am: 'ቅሬታዎ {reference} ደርሶናል።',
      om: "Komiin keessan {reference} nu ga'eera.",
    },
  },
  DISPUTE_RAISED_AGAINST: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['reference'],
    title: { en: 'A dispute involves you', am: 'እርስዎን የሚመለከት ቅሬታ', om: 'Komiin isin ilaallatu' },
    body: {
      en: 'Dispute {reference} involves you. You can add information in the app.',
      am: 'ቅሬታ {reference} እርስዎን ይመለከታል።',
      om: 'Komiin {reference} isin ilaallata. Appii keessatti odeeffannoo dabaluu dandeessu.',
    },
  },
  DISPUTE_UPDATED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['reference'],
    title: { en: 'Dispute update', am: 'የቅሬታ መረጃ', om: 'Haaromsa komii' },
    body: {
      en: 'There is an update on dispute {reference}.',
      am: 'በቅሬታ {reference} ላይ አዲስ መረጃ አለ።',
      om: 'Komii {reference} irratti haaromsi jira.',
    },
  },
  DISPUTE_RESOLVED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['reference'],
    title: { en: 'Dispute decided', am: 'ቅሬታ ተወስኗል', om: "Komiin murtaa'eera" },
    body: {
      en: 'Dispute {reference} was decided. See the outcome in the app.',
      am: 'ቅሬታ {reference} ተወስኗል።',
      om: "Komiin {reference} murtaa'eera. Bu'aa isaa appii keessatti ilaalaa.",
    },
    sms: {
      en: 'Digital Ekub: dispute {reference} was decided. See the app.',
      am: 'Digital Ekub፦ ቅሬታ {reference} ተወስኗል።',
      om: "Digital Ekub: komiin {reference} murtaa'eera. Appii ilaalaa.",
    },
  },

  // ------------------------------------------------------------------ subscriptions
  SUBSCRIPTION_ACTIVATED: {
    category: 'PAYMENT',
    channels: PUSH_INBOX,
    vars: ['planName'],
    title: { en: 'Subscription active', am: 'ደንበኝነት ተጀምሯል', om: 'Karoorri hojii irra jira' },
    body: {
      en: 'Your {planName} subscription is active.',
      am: 'የ{planName} ደንበኝነትዎ ተጀምሯል።',
      om: 'Karoorri keessan {planName} hojii irra jira.',
    },
  },
  SUBSCRIPTION_EXPIRING: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['planName', 'endDate'],
    title: { en: 'Subscription ending', am: 'ደንበኝነት ሊያበቃ ነው', om: 'Karoorri xumuramuuf jira' },
    body: {
      en: 'Your {planName} subscription ends {endDate}. Renew to keep its features.',
      am: 'የ{planName} ደንበኝነትዎ {endDate} ያበቃል።',
      om: 'Karoorri keessan {planName} {endDate} xumurama. Faayidaa isaa eeguuf haaromsaa.',
    },
    sms: {
      en: 'Digital Ekub: your {planName} plan ends {endDate}. Renew in the app.',
      am: 'Digital Ekub፦ {planName} {endDate} ያበቃል።',
      om: 'Digital Ekub: karoorri {planName} {endDate} xumurama. Appii keessatti haaromsaa.',
    },
  },
  SUBSCRIPTION_EXPIRED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['planName'],
    title: { en: 'Subscription ended', am: 'ደንበኝነት አብቅቷል', om: 'Karoorri xumurameera' },
    body: {
      en: 'Your {planName} subscription ended. Running groups continue; new ones need a plan.',
      am: 'የ{planName} ደንበኝነትዎ አብቅቷል።',
      om: 'Karoorri keessan {planName} xumurameera. Ekubonni hojii irra jiran itti fufu; haaraaf karoorri barbaachisa.',
    },
    sms: {
      en: 'Digital Ekub: your {planName} subscription ended.',
      am: 'Digital Ekub፦ የ{planName} ደንበኝነት አብቅቷል።',
      om: 'Digital Ekub: karoorri keessan {planName} xumurameera.',
    },
  },
  SUBSCRIPTION_PAYMENT_FAILED: {
    category: 'PAYMENT',
    channels: ALL,
    vars: ['planName'],
    title: {
      en: 'Subscription payment failed',
      am: 'የደንበኝነት ክፍያ አልተሳካም',
      om: 'Kaffaltiin karoora hin milkoofne',
    },
    body: {
      en: 'The payment for {planName} failed, so the subscription was not started.',
      am: 'የ{planName} ክፍያ አልተሳካም።',
      om: 'Kaffaltiin {planName} hin milkoofne, kanaaf karoorri hin jalqabne.',
    },
    sms: {
      en: 'Digital Ekub: the {planName} payment failed. Try again in the app.',
      am: 'Digital Ekub፦ የ{planName} ክፍያ አልተሳካም።',
      om: "Digital Ekub: kaffaltiin {planName} hin milkoofne. Appii keessatti irra deebi'aa yaalaa.",
    },
  },
} as const satisfies Record<string, TemplateDef>;

export type TemplateKey = keyof typeof TEMPLATES;

export function templateDef(key: string): TemplateDef | undefined {
  return (TEMPLATES as Record<string, TemplateDef>)[key];
}

/** Replaces `{name}` placeholders. A missing variable is a programming error, never a blank. */
export function render(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_m, name: string) => {
    const v = vars[name];
    if (v === undefined) throw new Error(`missing template variable "${name}"`);
    return v;
  });
}

/**
 * SMS segments: GSM-7 messages hold 160 characters (153 per part when split); anything else is
 * UCS-2, 70 characters (67 per part). Amharic is always UCS-2.
 */
export function smsSegments(text: string): number {
  // eslint-disable-next-line no-control-regex
  const gsm = /^[\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà]*$/.test(text);
  const [single, multi] = gsm ? [160, 153] : [70, 67];
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

/** Channels a user may switch off per category (docs/05 §12). */
export function isMandatory(category: NotificationCategory, channel: NotificationChannel): boolean {
  if (category === 'SECURITY') return true;
  if (category === 'PAYMENT' && channel === 'SMS') return true;
  return channel === 'IN_APP';
}

/** Default when the user has no stored preference: everything except MARKETING. */
export function defaultEnabled(category: NotificationCategory): boolean {
  return category !== 'MARKETING';
}
