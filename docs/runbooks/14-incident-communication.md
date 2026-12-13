# Incident communication

Who speaks: the incident lead drafts, the product owner approves, support publishes. Post in both
Amharic and English. Never include personal data or blame a named partner before they confirm.

Channels: in-app banner (`PUT /admin/config/support.banner`), push to affected users, status page,
support macros.

## Templates

**Investigating**

* en: "Some payments are taking longer than usual. Your money is safe and nothing is lost. We are
  working on it and will update you by {time}."
* am: "አንዳንድ ክፍያዎች ከወትሮው በላይ እየዘገዩ ነው። ገንዘብዎ ደህንነቱ የተጠበቀ ነው፤ ምንም አልጠፋም። እየሰራንበት ነው፤ እስከ {time} ድረስ እናሳውቅዎታለን።"

**Payouts paused**

* en: "Payouts are paused while we complete a safety check. Contributions are still recorded.
  Payouts will resume automatically; no action is needed."
* am: "የደህንነት ፍተሻ እስክንጨርስ ክፍያ መስጠት ለጊዜው ቆሟል። መዋጮዎች አሁንም ይመዘገባሉ። ክፍያዎች በራሳቸው ይቀጥላሉ፤ ምንም ማድረግ አያስፈልግዎትም።"

**Resolved**

* en: "The issue is fixed. Payments delayed between {start} and {end} have been completed. If
  something still looks wrong, open a dispute in the app."
* am: "ችግሩ ተፈቷል። ከ{start} እስከ {end} የዘገዩ ክፍያዎች ተጠናቀዋል። አሁንም ስህተት ካዩ በመተግበሪያው ውስጥ ቅሬታ ያቅርቡ።"

After the incident: post-mortem within 5 working days, blameless, with follow-up owners and dates.
Turn the banner off (`"active": false`).
