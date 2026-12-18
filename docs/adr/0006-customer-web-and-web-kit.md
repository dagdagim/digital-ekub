# ADR 0006 — Customer web app and the shared web kit

* **Status:** accepted (Phase 6, 2026-12-18)
* **Owners:** web lead, security
* **Builds on:** ADR 0005 (admin portal)

## Context

Phase 6 (docs/16) asks for a web client for customers and organizers with:

* BFF auth routes;
* generated, typed data hooks;
* Zod forms;
* role-based routing;
* organizer reports.

The design team builds the visual layer later. The admin portal (ADR 0005) already solved
sessions, CSRF, token refresh and contract-driven forms. A second copy of that code would
drift, and the security of both apps depends on it.

## Decisions

### 1. One kit, two apps

`packages/web-kit` holds what both Next.js apps share:

* `server/`: cookies, CSRF, single-flight refresh, the proxy and the sign-in helpers.
* `client/`: the browser fetch wrapper.
* `ui/`: the contract-driven form builder, value rendering and the step-up dialog.
* `scripts/gen-operations.mjs`: the operation registry generator.

Each app describes itself once with `defineBff({ app, secureEnv, refreshPath, allow })`:

* `app` sets the cookie names (`ekub_<app>_*`);
* `secureEnv` names the switch that turns off `__Host-`/`Secure` for local http;
* `refreshPath` is the app's refresh endpoint;
* `allow` decides which API paths the proxy forwards.

The kit ships TypeScript source; the apps compile it with `transpilePackages`. Nothing is
published.

### 2. What the customer BFF forwards

`apps/web` forwards `/bff/api/v1/*` to the API, **except** these paths, which answer 404:

* `/admin/*`, `/dev/*`, `/health*` and webhooks;
* the token endpoints: register, verify-otp, login, device-verified, refresh, logout and PIN
  reset.

Token endpoints run only inside `/bff/auth/<step>`, so a token never reaches page script.

`startSession` keeps any 2xx answer that carries tokens in cookies. Sign-in answers 200;
registration answers 201. It refuses to pass on a body that mentions a token it cannot use.

### 3. Sign-in steps (docs/10 §2)

* **Device.** A random `installationId` lives in an httpOnly cookie for one year. The API
  treats it as the browser's device, so a known browser signs in with phone and PIN, and a new
  one also confirms an SMS code.
* **Continuation tokens.** For registration and PIN reset, the token from `verify-otp` stays
  in an httpOnly *flow* cookie (10 minutes, `purpose:token`). The page only learns the next
  step (`{ next: 'REGISTRATION' | 'PIN_RESET' }`). The completing step reads and clears the
  cookie.
* **Terms.** The terms and privacy versions the customer accepts come from server
  configuration (`CURRENT_TERMS_VERSION`, `CURRENT_PRIVACY_VERSION`), not from the page.
* **Step-up.** A `STEP_UP_REQUIRED` answer opens a PIN dialog (`POST /auth/step-up`), then
  repeats the request with the same idempotency key.

### 4. Typed hooks from the contract

`openapi-typescript` turns `openapi.v1.json` into `src/generated/api.d.ts`.

* `useApi(path, { params, query })` and `useCommand(method, path)` are typed by path. A wrong
  path, a wrong body field or a misread response field fails to compile.
* Forms for API actions are generated from the request schema, as in the admin portal.
* Sign-in forms use Zod (`src/lib/schemas.ts`), which normalises Ethiopian numbers to
  `+251…`.

Writing the screens against these types exposed contract defects. They are fixed in the API:

* nullable strings documented as untyped objects;
* a lost agreement-hash location.

An e2e test now fails when a nullable property has no documented type.

Some endpoints still document no response body: disputes, organizer reports and dashboards,
and several staff endpoints. Their screens show the data generically until the API adds
response DTOs (a Phase 7 hardening item).

### 5. Role-based routing

* The API decides what a user may do. Groups, contributions and payouts carry
  `allowedActions`. The screens show exactly those actions and map each one to an operation.
  A unit test checks that every mapped operation exists.
* Organizer pages and navigation appear when `me.capabilities.canOrganize` is true. The API
  still enforces every rule.

### 6. Content Security Policy

`src/proxy.ts` sets a per-request nonce CSP:

* scripts: `'self'`, the nonce and `'strict-dynamic'`;
* styles: `'self'` and the nonce;
* `frame-ancestors 'none'`;
* `connect-src 'self'`.

The production build loads with no CSP errors. In development only:

* scripts also allow `'unsafe-eval'`, for React debugging;
* styles allow `'unsafe-inline'`, because the dev overlay sets inline style attributes.

## Consequences

* Session and CSRF fixes land once and protect both apps. `packages/web-kit/tests` covers
  them, and each app tests its own allow-list.
* Per-process refresh state still means one replica or sticky sessions per app (ADR 0005 §4).
* The worker process must boot on its own module graph. A provider that needs an API-only
  dependency (for example `SessionService`) must be registered only for the API. The e2e test
  `worker.e2e-spec.ts` guards this.
* The Flutter app (the other Phase 6 client) is not built here: the Flutter SDK is not on the
  build machine. It will use the same contract and the same `allowedActions` model.
