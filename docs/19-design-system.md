# 19 — Design system

One visual language for the customer web app, the staff portal and the mobile app. The tokens are
defined once per platform:

| Platform                | Where                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Web (customer, admin)   | `packages/web-kit/src/styles/tokens.css` (tokens), `kit.css` (components), `styles.css` export |
| Web components          | `packages/web-kit/src/ui` (`AppShell`, `Brand`, `Icon`, `kit.tsx`, `ActionForm`, `Value`)    |
| Mobile (Flutter)        | `apps/mobile/lib/shared/theme/tokens.dart`, `theme.dart`; widgets in `lib/shared/ui.dart`    |

## The idea

An Ekub answers two questions: *how much* and *when is it my turn*. The design is built from those.

- **Yellow is the pot.** One loud colour, the yellow of the Meskel daisy (`#ffc72c`), on ink
  (`#16181d`) and cool paper (`#f1f2f4`). It is always the pot, what to pay now, or whose turn it is.
  It is a surface with ink on it in both themes, never a text colour on white.
- **The round track.** One cell per round, in payout order: paid out, in progress, yours, still to
  come. It is the one drawing every app shares (`apps/web/src/components/track.tsx`, `RoundTrack` in
  Flutter). Past eight rounds it wraps; past 24 it becomes a bar.

## Principles

- **Money is the main thing on a page.** Customers read "2,500 birr" (decimals only when there are
  santim; "ብር" in the Amharic app). Staff read "2,500.00 ETB". Amounts use tabular figures
  (`Money` on the web, `MoneyText` in Flutter), are kept as decimal strings and never become floats.
- **Ink does the work.** Primary buttons, headings and the current place are ink (yellow on dark).
  Status colours (good, warn, bad, info) always come with a word, never colour alone.
- **One type family.** Archivo, a variable font with a width axis: set wide and heavy for names and
  amounts, at normal width for everything else. IBM Plex Mono is for codes, Noto Sans Ethiopic for
  Amharic. The web self-hosts them through `next/font` (`font-src 'self'`); the mobile app bundles
  static cuts of Archivo (`apps/mobile/assets/fonts`, SIL OFL) and uses the phone's Ethiopic font.
- **Ask in plain words.** A customer is never asked for an id, a hash or JSON. The page supplies what
  it knows (`given`), and `apps/web/src/lib/form-copy.ts` words the rest.
- **4/8 spacing**, radii 6/10/18 px (4/7/10 for staff), 44 px controls (32 px for staff).
- **Density by app.** `<body data-density="comfortable">` for customers and `"compact"` for staff.
  Customers have a top bar, and a tab bar on phones. Staff have a paper side rail with the current
  section in yellow; their home page is the day's work list (what waits, oldest first), and each
  record page puts the decision and its buttons next to the evidence.
- **States are designed, not left over.** Every query has loading (skeleton), empty (icon, sentence,
  next step) and error (what happened, retry) states (`QueryState`, `EmptyState`, `AsyncBody`).
- **Accessible by default.** There is a visible focus ring on everything focusable and a skip link.
  Labels are tied to their inputs, with hints and errors linked through `aria-describedby`. Tabs
  follow the ARIA pattern. Text meets WCAG AA contrast in both themes, layouts work from 360 px up,
  and `prefers-reduced-motion` is respected.

## Brand and motion

- **The mark.** Six members on a ring, the yellow one whose turn it is, a hand from the pot in the
  middle pointing at them. Sources are in `docs/brand/`: the mark (light and dark), the lockup and
  the app icon with its adaptive-icon foreground and monochrome layer. The customer icon is ink on
  yellow with the turn in white; the staff icon is white on ink with the turn in yellow. The app icons, the Android and
  iOS launch screens and the web `icon.svg` / `apple-icon.png` are exported from these.
- **Loading is the mark.** `BrandLoader` (web-kit) and `BrandLoader` (mobile `shared/brand.dart`)
  tilt the ring back in perspective, move the turn round the members with the hand following it, and
  spin the pot above the middle like a coin. It replaces spinners on start-up, route changes and
  data loads.
- **Depth only where it carries meaning.** Pages settle in with a slight 3D tilt; things that can be
  opened lift on hover; the welcome pages turn in perspective as they are swiped. All web motion is
  CSS (`packages/web-kit/src/styles/motion.css`), and both platforms keep still under
  reduced-motion settings.
- **Start-up on the phone.** The native splash (yellow, the mark at 150 dp) hands over to an
  animated Flutter splash in the same place: the ring tips back, the turn goes once round, the name
  comes in. A first run then shows three welcome pages (`features/launch/`), once per install and
  never to someone already signed in.

## The phone app's finish

The colours stay exactly as above. What changed is how the app feels in the hand
(`apps/mobile/lib/shared/motion.dart`, `glyphs.dart`, `features/discover/ekub_deck.dart`):

- **Own icons.** The tabs, the start buttons, the shortcuts and the card details use a small set
  drawn for the app on a 24-unit grid with one round stroke (`Glyph`). Several carry the brand:
  Ekubs are the members' ring with one turn marked, the home has the pot's coin for a door, "create"
  is the ring with room for one more. A selected tab draws its icon solid and settles in with a
  small lift.
- **Ekubs to join, one card at a time.** Find an Ekub is a deck: one card in front, lifted, with
  the next ones peeking at the sides; swipe or use the arrows ("2 of 9" under it). A tap opens the
  card in place: what the organiser wrote, the savings goal, how many Ekubs they finished, and the
  way in. Moving on closes it.
- **Touch answers.** Cards and big buttons sink a little while pressed, give a light haptic tick
  and lift their shadow (`Pressable`).
- **Quiet motion.** Pages rise a few pixels as they fade in (iOS keeps its own slide and swipe back);
  list rows land one after the other; the amount due counts up once when Home opens.
- **Depth.** Panels sit on a faint, wide shadow cast in the ink colour; in the dark theme lines and
  surface steps carry depth instead.
- **Still when asked.** Everything above stops when the phone asks for less motion or the member
  turns on Lite mode. The deck then changes card and opens in place without animating.

Screenshots: `docs/screenshots/mobile/`, made by `EKUB_SCREENSHOTS=1 flutter test test/screenshots`
(the app's own fonts over fake data, no phone needed).

## Guides and logos

- **On-screen guides.** Every screen has a short guide: a dimmed page with a ring round the part
  being explained, a card with Back, Next (Got it on the last step) and Skip, and "Don't show tips
  again" on the first step. A guide opens once by itself, the first time its screen has its data,
  never over someone typing; the help button (?) opens it again. Web: `ScreenGuide` and
  `guide-state` in web-kit, texts in `apps/web/src/lib/guides.ts` and `apps/admin/src/lib/guides.ts`.
  Mobile: `lib/shared/guide.dart`, which remembers what was seen in the keystore; Profile → Help
  turns tips off or shows them all again.
- **Provider logos.** Wallets and banks are picked by their logo (telebirr, CBE Birr, M-Pesa, CBE,
  Awash, Abyssinia, Dashen, Hibret), on a white tile so each mark keeps its colours in both themes.
  Web: `apps/web/src/assets/providers`, `lib/providers.ts`; mobile: `assets/providers`,
  `lib/shared/pay_providers.dart`. The number is checked before it is sent, so a CBE account number
  under CBE Birr, or a phone number under a bank, gets a sentence that says what to do.
  The logos are the companies' trademarks: get each one's permission before launch.

## Themes

The customer web app opens in **light**. A switch in the account menu offers Light, Dark and
Auto (follow the device). The choice is a cookie (`ekub-theme`), read on the server into
`<html data-theme>`, so pages render in the right theme with no flash and no inline script.
Dark tokens apply to `[data-theme='dark']`, and under `prefers-color-scheme: dark` to any page
that has not chosen light. The staff portal has the same switch and cookie.

## Constraints

- **No inline styles.** Production CSP has no `'unsafe-inline'` in `style-src` (`src/proxy.ts`), so
  there are no `style={…}` attributes and no runtime CSS-in-JS. Proportions such as "members 3 of 4"
  use `<progress>` elements, and SVG presentation attributes carry the drawing.
- **Codes and words.** Every app shows words (`RECRUITING` → "Recruiting"). `CodeStyleProvider` is
  `'words'` for customers and `'codes'` for staff, who also get the code itself on hover, amounts with
  the currency code, and the API's own field descriptions in forms.
- **Generated forms stay generated.** `ActionForm` renders any OpenAPI operation. Its labels,
  validation and API error mapping live in one place, so a new endpoint gets the same look for free.

## Not yet done

- The mobile app has no light/dark switch yet; it follows the device.
- The Amharic texts (web guides, the mobile app) need a review by a native speaker before launch.
