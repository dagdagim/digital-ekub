# 19 — Design system

One visual language for the customer web app, the staff portal and the mobile app. The tokens are
defined once per platform:

| Platform                | Where                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Web (customer, admin)   | `packages/web-kit/src/styles/tokens.css` (tokens), `kit.css` (components), `styles.css` export |
| Web components          | `packages/web-kit/src/ui` (`AppShell`, `Brand`, `Icon`, `kit.tsx`, `ActionForm`, `Value`)    |
| Mobile (Flutter)        | `apps/mobile/lib/shared/theme/tokens.dart`, `theme.dart`; widgets in `lib/shared/ui.dart`    |

## Principles

- **Money is the main thing on a page.** Amounts are always ETB with two decimals, tabular figures,
  the currency set smaller (`Money` on the web, `MoneyText` in Flutter). They are kept as decimal
  strings and never parsed into floats.
- **One accent.** Evergreen (`#1c5a43`; `#6cc19a` in dark mode) marks the primary action and the
  current place. Gold (`#a8741c`) appears only in the brand mark and for "your turn". Status colours
  (good, warn, bad, info) are muted and always paired with a word, never colour alone.
- **Warm paper, not white glare.** Neutrals are warm greys (`--canvas #f5f3ee`). Surfaces have
  hairline borders and almost no shadow.
- **Type with a job.** Fraunces (display) for page titles in the customer app; IBM Plex Sans for
  everything else; IBM Plex Mono for codes and ids; Noto Sans Ethiopic for Amharic. The fonts are
  self-hosted through `next/font` (`font-src 'self'`). The staff portal sets titles in the sans
  face. Mobile uses the platform's sans (Roboto or SF) with the same scale.
- **4/8 spacing**, radii 4/6/10 px, 40 px controls (32 px in the staff portal).
- **Density by app.** `<body data-density="comfortable">` for customers and `"compact"` for staff.
  The staff portal also has a dark ink rail, so staff always know they are in the privileged tool.
- **States are designed, not left over.** Every query has loading (skeleton), empty (icon, sentence,
  next step) and error (what happened, retry) states (`QueryState`, `EmptyState`, `AsyncBody`).
- **Accessible by default.** There is a visible focus ring on everything focusable and a skip link.
  Labels are tied to their inputs, with hints and errors linked through `aria-describedby`. Tabs
  follow the ARIA pattern. Text meets WCAG AA contrast in both themes, layouts work from 360 px up,
  and `prefers-reduced-motion` is respected.

## Brand and motion

- **The mark.** Six members on a ring, the gold one whose turn it is, a hand from the pot in the
  middle pointing at them. Sources are in `docs/brand/`: the mark (light and dark), the lockup and
  the app icon with its adaptive-icon foreground and monochrome layer. The app icons, the Android and
  iOS launch screens and the web `icon.svg` / `apple-icon.png` are exported from these.
- **Loading is the mark.** `BrandLoader` (web-kit) and `BrandLoader` (mobile `shared/brand.dart`)
  tilt the ring back in perspective, move the turn round the members with the hand following it, and
  spin the pot above the middle like a coin. It replaces spinners on start-up, route changes and
  data loads.
- **Depth only where it carries meaning.** Pages settle in with a slight 3D tilt; things that can be
  opened lift on hover; the welcome pages turn in perspective as they are swiped. All web motion is
  CSS (`packages/web-kit/src/styles/motion.css`), and both platforms keep still under
  reduced-motion settings.
- **Start-up on the phone.** The native splash (green, the mark at 150 dp) hands over to an
  animated Flutter splash in the same place: the ring tips back, the turn goes once round, the name
  comes in. A first run then shows three welcome pages (`features/launch/`), once per install and
  never to someone already signed in.

## Themes

The customer web app opens in **light**. A switch at the foot of the menu offers Light, Dark and
Auto (follow the device). The choice is a cookie (`ekub-theme`), read on the server into
`<html data-theme>`, so pages render in the right theme with no flash and no inline script.
Dark tokens apply to `[data-theme='dark']`, and under `prefers-color-scheme: dark` to any page
that has not chosen light.

## Constraints

- **No inline styles.** Production CSP has no `'unsafe-inline'` in `style-src` (`src/proxy.ts`), so
  there are no `style={…}` attributes and no runtime CSS-in-JS. Proportions such as "members 3 of 4"
  use `<progress>` elements, and SVG presentation attributes carry the drawing.
- **Codes and words.** `CodeStyleProvider` is `'words'` in the customer app (`RECRUITING` →
  "Recruiting") and `'codes'` in the staff portal, where raw values are what staff search for.
- **Generated forms stay generated.** `ActionForm` renders any OpenAPI operation. Its labels,
  validation and API error mapping live in one place, so a new endpoint gets the same look for free.

## Not yet done

- The mobile app uses platform fonts. Bundling Fraunces and IBM Plex as assets would match the web
  exactly.
- The mobile app has no light/dark switch yet; it follows the device. The staff portal follows the device too.
