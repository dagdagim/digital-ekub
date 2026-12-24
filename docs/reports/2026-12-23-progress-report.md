# Digital Ekub: progress report (23 December 2026)

Branch `feat/manual-payments-draw-trust`. Everything up to the security pass (0f99762) is pushed.
The commits after it (42cd510 to this report) are **local only** and wait for your go-ahead to push.

## 1. The work list

| # | Item | Status | Commits |
|---|------|--------|---------|
| 1 | Goal Ekub: a named goal for the group and for each member, with amount saved and amount left | Done | 032383a, e7f6ae8 |
| 2 | Lite data mode in the mobile app | Done | e086661 |
| 3 | Afaan Oromo: notifications, SMS, the mobile app and now the website | Done | 4d3682f, 633dae5, 61d60e3, 083aa3f |
| 4 | Security pass (section 3 below) | Done, pushed | 0f99762 |
| 5 | Contracts and app clients regenerated; staff-portal pages for every new admin action | Done | 42cd510 |
| 6 | Premium mobile design on the same colours (with screenshots) | Done | 4c721c0 |
| 7 | Mobile, web and staff-portal screens for all new features | Done | fe5417c … 79aa7eb |
| 8 | Local database refreshed with demo data | Done | 75e109b |
| 9 | This report | Done | — |

Screens added in step 7, on mobile and web:
- signing the agreement;
- savings certificates and the public check page;
- helping a relative;
- sharing and referrals;
- goals;
- turns (open draw, swapping turns, payment states, trust badges);
- paying Digital Ekub by transfer (plans, featured listings);
- company-run Ekubs and featured listings.

The whole website now works in English, Amharic and Afaan Oromo.

I also found and fixed a gap: neither create form (web or mobile) offered the random draw, although the API supported it (79aa7eb).

## 2. Seeing the demo

The local `Ekub` database now holds a demo set, created through the real API. Rules, agreement hashes, the ledger and the audit log are therefore consistent.

| What | Where to look |
|------|---------------|
| Running Ekub "Merkato Traders Weekly": 2 turns paid and confirmed, 1 transfer waiting for the organizer's check, 2 due | Ekub page, organizer's "to check" list |
| A member's own goal (Hana: 16% of 12,000 ETB) | Hana's view of Merkato |
| A swap request waiting for Dawit | Turns tab (Dawit or Meron) |
| "Family Draw Ekub": full, random draw ready to hold | Organizer's Ekub page |
| "Wedding Savings Circle": goal Ekub, recruiting | Ekub page |
| Two public Ekubs: Bole (featured for 7 days), Piassa (featured transfer waiting for staff) | Discover; staff portal → manual payments |
| Company-run Ekub "Digital Ekub Monthly 5,000" with 3 applicants | Discover; staff portal → company Ekubs |
| Professional and Premium plans, 50 ETB/day featured price, company Telebirr account | Subscription page; staff portal |

**Sign in:**
- The organizer is **0970100000**; the members are 0970100001 to 0970100011.
- The PIN is in `apps/api/.env.demo` (git-ignored). I never displayed it.
- Public and company Ekubs need `PUBLIC_EKUB_ENABLED=true`, `CUSTODY_ENABLED=true` and `CUSTODY_AUTHORISATION_REF` set for the running API. Your `.env` has them off, so I left it alone.

To rebuild the set on another development database, run `npm run demo:seed -- --out .env.demo` in `apps/api`:
- it refuses anything but development;
- an interrupted run can be resumed;
- the staff accounts it uses for second approvals have secrets that exist only in memory, and they are suspended at the end.

## 3. Security

| Requirement | Already there | Added in this work |
|---|---|---|
| 1. Sensitive data encrypted at rest; only the right staff role sees it; every view logged | Fayda numbers and receiving-account numbers encrypted (AES-256-GCM) with a separate hash for lookups and masked display; KYC cases open only with `kyc:review`; `kyc.case_viewed` audited | **ID photos and face scans** are now encrypted before they reach storage. Staff open them through a one-minute signed link tied to their own account, and both issuing and opening are audited. The mobile app's offline cache is encrypted with a key held in the device keystore and destroyed at sign-out. |
| 2. Staff sign in only with two-step verification | Password plus mandatory TOTP; a code can't be reused; 5 attempts per 15 minutes per email; staff step-up for sensitive actions | — (checked, nothing missing) |
| 3. Large payouts and changes to receiving accounts need a second admin | Maker-checker approval requests, where the maker can't approve: company payouts above `PAYOUT_DUAL_APPROVAL_THRESHOLD` (50,000 ETB by default), the company's receiving accounts, and prices | — (checked). Customers' own receiving accounts use a **cooldown plus alerts** instead of staff approval (see section 4). |
| 4. Every approval, rejection and money change in the audit log | Approvals, rejections, KYC decisions, ledger postings | Payments that **succeed, are reversed or are held**, and referral credit granted, used or returned. |
| 5. Reused screenshot and reused transaction ID; suspicious payments flagged | A transaction ID counts once across the whole platform, however it's typed; risk holds | Exact-copy screenshot detection (SHA-256). Transfers proved **only by a screenshot** are always flagged for review, because a re-saved copy has new bytes. |
| 6. Rate limits, lockouts and safe file checks | Limits on sign-in (per phone and per IP), OTP, uploads; PIN lockout | ID-check submissions limited to 5 a day per user. Limits on every phone-photo handoff step. Strict file checks on every upload, replacing the virus scanner on free hosting: only JPEG, PNG and PDF; the type must match the file's bytes; nothing hidden after the file; images rebuilt without metadata; PDFs with active content refused. |

## 4. Judgement calls to review

1. **Customer receiving-account changes** use a cooldown and alerts, not a second admin. A second admin for every customer would stall payouts. Large payouts still need two staff.
2. **Strict file checks are weaker than a virus scanner (ClamAV).** They were chosen to stay on free hosting. ClamAV can be switched back on with `MALWARE_SCANNER=clamd`.
3. **Screenshot reuse:** only exact copies are detected. Perceptual hashing was left out, so screenshot-only proofs always go to review instead.
4. **The staff portal stays in English.** The customer website and app are in all three languages.
5. **Translations need a native speaker's review**, especially Afaan Oromo, before launch.
6. **Dates on most web pages use the English format.** Only the public certificate check page follows the chosen language.
7. **Texts that come from the server stay English** on the website: eligibility messages and error details. The agreement template does too.
8. **"Acting for a relative"** is held in memory, so it ends on page reload.
9. **Company Ekubs** use a fixed rotation order: an admin-made random draw is turned into a rotation.
10. **Mobile screenshots** come from a render test, not a phone.
11. **Payment provider logos** need permission from each brand before launch.

## 5. Next steps (each needs you)

- **Push** the local commits (42cd510 through this report). Say the word.
- **Rotate the smshub API key**: it was pasted into a chat. Use the new one only as a Vercel secret.
- **Hosting on Vercel** (Hobby plan, free):
  - Postgres on Vercel, Upstash Redis, Cloudflare R2, Firebase, smshub.
  - It needs your accounts and your approval before I deploy.
  - The Hobby plan is for **non-commercial use only**; a paying launch needs Vercel Pro.
- **Telegram bot**, after hosting: it needs a bot token from @BotFather.
