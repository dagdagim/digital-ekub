# ADR 0005 — Admin portal: BFF sessions and a contract-driven UI

* **Status:** accepted (Phase 6, 2026-12-13)
* **Owners:** web lead, security, operations

## Context

Phase 6 (docs/16) delivers the clients' functional layers. Staff use them to run the back
office: KYC, disputes, payouts, refunds, reconciliation, the ledger, configuration and
operations. The visual design comes later from the design team. This ADR records how
`apps/admin` signs staff in and how it covers 80+ staff operations without a hand-built screen
for each one.

## Decisions

### Sessions (docs/10 §2)

1. **Backend-for-frontend.** The browser talks only to the portal's own origin. Route handlers
   under `/bff` hold the tokens:
   * `/bff/auth/login` exchanges email + password + TOTP for a token pair.
   * `/bff/auth/logout` ends the API session.
   * `/bff/api/v1/admin/*` forwards to `API_URL` with the bearer token.

   The proxy allows nothing outside `/api/v1/admin/` and refuses traversal and encoded
   separators. The login and refresh endpoints are reachable only from the server.
2. **Cookies.**
   * The access token, its expiry and the refresh token are `httpOnly`, `Secure`,
     `SameSite=Strict` cookies with the `__Host-` prefix. Plain names are used only when
     `ADMIN_COOKIE_SECURE=false`, for local http.
   * Neither token is ever readable by page script.
   * A lint rule bans `localStorage` and `sessionStorage` in the portal.
3. **CSRF.** Every state-changing request must pass two checks, on top of SameSite=Strict:
   * the `Origin` must match the portal (or `Sec-Fetch-Site` must be `same-origin`);
   * the `x-csrf-token` header must equal the double-submit cookie (compared in constant time).

   The cookie is reissued when a returning browser lacks it.
4. **Single-flight refresh.**
   * **Problem:** the API rotates refresh tokens and revokes the whole session when a used one
     is presented again. A dashboard firing parallel requests would trip that.
   * **Fix:** the BFF refreshes once per refresh token. Concurrent requests await the same
     promise.
   * **Late requests:** for 60 s, a request that still carries the old cookie gets the new pair
     instead of reusing the old token.
   * **Consequence:** this state is per process. **Run the portal as one replica, or with
     session affinity.** A shared store (Redis) would be needed to scale out; that is not
     worth it for an internal tool with a few dozen users.
5. **Step-up.**
   * Signing in with TOTP opens the step-up window.
   * When the API later answers `STEP_UP_REQUIRED` (from `@RequireStepUp` or from a
     permission marked `requiresStepUp`), the page asks for a fresh code, calls
     `/admin/auth/step-up`, and repeats the call once.
   * The API refuses a code reused within 120 s, so the dialog always needs the next code.
6. **Session end.** On `SESSION_REVOKED`, `REFRESH_TOKEN_INVALID`, `UNAUTHENTICATED` or a refused
   refresh, the BFF clears the cookies and the page returns to sign-in.

### A UI generated from the contract

7. **The contract is the screen spec.** The API now marks each operation in the OpenAPI document
   with `x-permissions`, `x-step-up` and `x-idempotent` (and the `Idempotency-Key` header).
   `scripts/gen-operations.mjs` turns the staff operations into `src/generated/operations.json`
   with `$ref`-free request schemas. A unit test fails when that file is out of date with
   `packages/api-contracts`.
8. **Sections, not screens.** `src/lib/sections.ts` lists the pages, each with:
   * its list operation, plus the filters that come from its query parameters;
   * its detail operation;
   * its preferred columns;
   * any page-level or row-level actions.

   Actions on a record are discovered from the registry: every `POST`/`PUT`/`PATCH` at or below
   the detail path. A new API action therefore appears without UI work. A unit test checks that
   every staff operation is reachable from some page.
9. **Forms from request schemas.** Field types map to inputs:
   * enum → select; boolean → checkbox; date-time → date input;
   * nested object → fieldset (left out when untouched and optional);
   * free-form object → JSON.

   Money stays a decimal string end to end. Dangerous verbs (suspend, reject, void, …) ask for
   confirmation.
10. **Idempotency keys belong to a submission.** The key is created when the form opens and is
    reused unchanged for retries of the same submission, including the retry after step-up. It
    changes when the input changes or after a success, so a double click or a timeout cannot
    execute an action twice.
11. **The API decides.** The portal hides navigation and actions the staff member lacks
    permission for (from `GET /admin/auth/me`, added in this phase), but that is convenience only:
    every check is enforced by the API, and a 403 is shown as returned.

### Contract fix found on the way

12. **Unique DTO class names.** Swagger names a schema after its class. Two classes named `NoteDto`
    (and `RequiredNoteDto`, `EligibilityCheckResponse`) had collapsed into one schema, so the
    contract documented the wrong body for the fire drill and the dead-letter actions. The
    classes were renamed and a unit test (`dto-names.spec.ts`) now fails on any duplicate.

## Consequences and open items

* The portal is functional but plain; the design team restyles it (`globals.css` is the only
  stylesheet). Specialised views (e.g. a KYC document viewer side by side with the form, a
  payout four-eyes summary) can replace the generic detail page per section when needed.
* Playwright critical flows on staging (the docs/16 exit criterion) are not done: there is no
  staging environment yet. `scripts/smoke.mjs` covers the same path against a local API:
  sign-in, permissions, every allowed read, CSRF, step-up, refresh rotation under parallel load,
  and sign-out.
* The customer/organizer web app and the Flutter app (the rest of Phase 6) follow separately.
