import type { Locale } from '@prisma/client';

type T = Record<Locale, string>;

/** What the bot says, in the person's language. `{x}` are filled in by say(). */
export const BOT_TEXT = {
  welcome: {
    en: 'Welcome to Digital Ekub. To link your account, open the app, go to Profile → Telegram and tap “Connect Telegram”.',
    am: 'እንኳን ወደ Digital Ekub በደህና መጡ። መለያዎን ለማገናኘት መተግበሪያውን ከፍተው መገለጫ → ቴሌግራም ውስጥ «ቴሌግራምን ያገናኙ» ይጫኑ።',
    om: 'Baga gara Digital Ekub dhuftan. Herrega keessan walqabsiisuuf appii banaa, Profaayilii → Telegram keessatti “Telegram walqabsiisi” tuqaa.',
  },
  linked: {
    en: 'Linked to your Digital Ekub account, {name}. You will get payment reminders and draw results here.\n\nTo report a payment, send the screenshot of the transfer here.\n/next shows what is due. /unlink stops the messages.',
    am: '{name}፣ ከ Digital Ekub መለያዎ ጋር ተገናኝቷል። የክፍያ ማስታወሻዎችና የዕጣ ውጤቶች እዚህ ይደርሱዎታል።\n\nክፍያ ለማሳወቅ የዝውውሩን ስክሪንሾት እዚህ ይላኩ።\n/next የሚከፈለውን ያሳያል። /unlink መልዕክቶቹን ያቆማል።',
    om: '{name}, herrega Digital Ekub keessan waliin walqabateera. Yaadachiisni kaffaltii fi bu’aan carraa as isin ga’a.\n\nKaffaltii beeksisuuf, suuraa (screenshot) dabarsaa as ergaa.\n/next waan kaffalamuu qabu agarsiisa. /unlink ergaawwan dhaabsisa.',
  },
  codeInvalid: {
    en: 'This link has expired or was already used. Open the app and tap “Connect Telegram” again.',
    am: 'ይህ ማገናኛ ጊዜው አልፎበታል ወይም ጥቅም ላይ ውሏል። መተግበሪያውን ከፍተው «ቴሌግራምን ያገናኙ» እንደገና ይጫኑ።',
    om: 'Liinkiin kun yeroon isaa darbeera ykn duraan itti fayyadameera. Appii banaatii “Telegram walqabsiisi” irra deebi’aa tuqaa.',
  },
  chatTaken: {
    en: 'This Telegram account is already linked to another Digital Ekub account. Send /unlink first.',
    am: 'ይህ የቴሌግራም መለያ ከሌላ Digital Ekub መለያ ጋር ተገናኝቷል። መጀመሪያ /unlink ይላኩ።',
    om: 'Herregni Telegram kun herrega Digital Ekub biraa waliin walqabateera. Dura /unlink ergaa.',
  },
  notLinked: {
    en: 'Link your account first: open the app, go to Profile → Telegram and tap “Connect Telegram”.',
    am: 'መጀመሪያ መለያዎን ያገናኙ፦ መተግበሪያውን ከፍተው መገለጫ → ቴሌግራም ውስጥ «ቴሌግራምን ያገናኙ» ይጫኑ።',
    om: 'Dura herrega keessan walqabsiisaa: appii banaa, Profaayilii → Telegram keessatti “Telegram walqabsiisi” tuqaa.',
  },
  unlinked: {
    en: 'Unlinked. You will not get Digital Ekub messages here any more.',
    am: 'ተለያይቷል። ከእንግዲህ የ Digital Ekub መልዕክቶች እዚህ አይደርሱዎትም።',
    om: 'Addaan citeera. Kana booda ergaan Digital Ekub as isin hin ga’u.',
  },
  openApp: { en: 'Open Digital Ekub', am: 'Digital Ekub ክፈት', om: 'Digital Ekub bani' },
  help: {
    en: 'Send a screenshot of your transfer to report a payment.\n/next: what is due\n/unlink: stop messages here',
    am: 'ክፍያ ለማሳወቅ የዝውውሩን ስክሪንሾት ይላኩ።\n/next፦ የሚከፈለው\n/unlink፦ መልዕክቶችን አቁም',
    om: 'Kaffaltii beeksisuuf suuraa dabarsaa ergaa.\n/next: waan kaffalamuu qabu\n/unlink: ergaawwan dhaabsisi',
  },
  nothingDue: {
    en: 'Nothing to pay right now.',
    am: 'አሁን የሚከፈል የለም።',
    om: 'Amma waanti kaffalamu hin jiru.',
  },
  dueHeader: { en: 'Due now:', am: 'አሁን የሚከፈል፦', om: 'Amma kan kaffalamu:' },
  dueLine: {
    en: '• {group}, round {round}: {amount}, by {date}',
    am: '• {group}፣ ዙር {round}፦ {amount}፣ እስከ {date}',
    om: '• {group}, marsaa {round}: {amount}, hanga {date}',
  },
  pickPayment: {
    en: 'Which payment is this screenshot for?',
    am: 'ይህ ስክሪንሾት ለየትኛው ክፍያ ነው?',
    om: 'Suuraan kun kaffaltii kamiif?',
  },
  pickMethod: {
    en: 'How did you send the money?',
    am: 'ገንዘቡን በምን ላኩ?',
    om: 'Maallaqa akkamitti ergitan?',
  },
  bank: { en: 'Bank transfer (CBE)', am: 'የባንክ ዝውውር (ንግድ ባንክ)', om: 'Dabarsa baankii (CBE)' },
  recorded: {
    en: 'Thank you. Your payment for {group} ({amount}) was sent for confirmation. You will hear here once it is confirmed.',
    am: 'እናመሰግናለን። ለ{group} ({amount}) ያደረጉት ክፍያ ለማረጋገጫ ተልኳል። ሲረጋገጥ እዚህ ይነገርዎታል።',
    om: 'Galatoomaa. Kaffaltiin {group} ({amount}) mirkaneessaaf ergameera. Yeroo mirkanaa’u as isinitti himama.',
  },
  photoRejected: {
    en: 'This picture could not be accepted. Send a clear screenshot of the transfer as a photo.',
    am: 'ይህ ምስል ተቀባይነት አላገኘም። የዝውውሩን ግልጽ ስክሪንሾት እንደ ፎቶ ይላኩ።',
    om: 'Suuraan kun hin fudhatamne. Suuraa dabarsaa ifaa ta’e akka suuraatti ergaa.',
  },
  expired: {
    en: 'That choice has expired. Send the screenshot again.',
    am: 'ይህ ምርጫ ጊዜው አልፏል። ስክሪንሾቱን እንደገና ይላኩ።',
    om: 'Filannoon kun yeroon isaa darbeera. Suuraa irra deebi’aa ergaa.',
  },
  failed: {
    en: 'The payment was not recorded: {reason}\nYou can also report it in the app.',
    am: 'ክፍያው አልተመዘገበም፦ {reason}\nበመተግበሪያውም ማሳወቅ ይችላሉ።',
    om: 'Kaffaltiin hin galmoofne: {reason}\nAppii keessattis beeksisuu dandeessu.',
  },
  proofUsed: {
    en: 'this screenshot or transaction was already used for another payment.',
    am: 'ይህ ስክሪንሾት ወይም ግብይት ለሌላ ክፍያ ጥቅም ላይ ውሏል።',
    om: 'suuraan ykn daldalli kun kaffaltii biraaf duraan itti fayyadameera.',
  },
  notPayable: {
    en: 'this payment cannot be reported now (already paid or being checked).',
    am: 'ይህ ክፍያ አሁን ሊመዘገብ አይችልም (ተከፍሏል ወይም እየተረጋገጠ ነው)።',
    om: 'kaffaltiin kun amma galmaa’uu hin danda’u (kaffalameera ykn mirkanaa’aa jira).',
  },
  other: {
    en: 'something went wrong.',
    am: 'ችግር ተፈጥሯል።',
    om: 'rakkoon uumameera.',
  },
} satisfies Record<string, T>;

export type BotTextKey = keyof typeof BOT_TEXT;

export function say(locale: Locale, key: BotTextKey, vars: Record<string, string> = {}): string {
  const text = BOT_TEXT[key][locale] ?? BOT_TEXT[key].en;
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}
