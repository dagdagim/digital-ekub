# ADR 0007 — Flutter mobile app

* **Status:** accepted (Phase 6, 2026-12-18)
* **Owners:** mobile lead, security
* **Builds on:** ADR 0006 (customer web app), docs/10 §9 (mobile security), docs/16 Phase 6

## Context

Phase 6 asks for the Flutter app (`apps/mobile`) with:

* a client generated from the contract;
* a Dio auth interceptor with single-flight refresh;
* secure storage, Riverpod repositories and GoRouter guards by session;
* push that triggers a refetch;
* offline-safe behaviour: cached reads, no offline money commands, idempotency keys kept on the
  device;
* Amharic and English, and error-code mapping.

It uses the same contract and the same `allowedActions` model as the web app. Where this ADR
and docs/01, docs/02 or docs/10 differ, this ADR records the decision.

## Decisions

### 1. A small in-repo generator instead of swagger_parser + Freezed

docs/02 names swagger_parser with Freezed and json_serializable. We generate the client with
`apps/mobile/packages/api_client/tool/generator.dart` instead. It reads
`openapi.v1.json` and writes plain immutable Dart classes and one class per controller.

* **No build_runner.** The generated files are committed. `dart test` fails when they are out
  of date with the contract, the same rule as the web's generated types.
* **Enums stay strings** (the allowed values are in each field's doc comment). An app already
  installed keeps working when the API adds a status; a generated Dart enum would throw.
* **Strict parsing.** A wrong type throws `FormatException` instead of passing silently, so a
  contract mismatch shows up in tests, not as a wrong screen.
* **The contract's extensions travel with each request:** `operationId`, `x-step-up`, and
  `x-idempotent` as `Idempotency-Key` header parameters. Operations with two success bodies
  (sign-in: 200 tokens or 202 SMS challenge) get a result type.
* Only customer operations are generated (`/admin`, `/dev` and `/webhooks` are excluded).

swagger_parser could not express the last two points without hand-written wrappers, and
Freezed adds a code-generation step to every build for value types the app never copies or
compares.

### 2. One package, no melos

docs/02 mentions melos for the Flutter packages. There is one internal package
(`api_client`), referenced by path, so melos would add a tool without removing any work. We
add it when a second package appears.

### 3. Offline rules

* Reads (GET) keep their last good answer in app-private storage. When the API cannot be
  reached, the screen shows that answer with an offline banner. An API error is never hidden
  by the cache. Signing out deletes the cache.
* Commands are never queued. Each money or membership command takes a key from `CommandKeys`.
  The key is derived from the operation and its inputs and kept in the keystore for 24 hours
  (the API's idempotency window). It is released once the API has decided (success or a 4xx).
  It is kept when the outcome is unknown (offline, timeout, 5xx, `REQUEST_IN_PROGRESS`), so the
  customer's "try again", even after a restart, can't apply the command twice.
* Inputs that would change on every tap are made stable. For example, a payment recorded as
  made "today" uses the start of the current hour, not the current second.

### 4. Session handling

* Tokens and the installation id live only in `flutter_secure_storage`, readable after first
  unlock and on this device only. Android backups and device transfer are turned off, so they
  never move to another phone.
* Refresh is single-flight across concurrent requests (refresh tokens rotate, and reuse revokes
  the session). It also happens before a request when the access token is about to expire.
* `SESSION_REVOKED`, `REFRESH_TOKEN_INVALID`, and a refresh refused with 401 or 403 end the
  session. A network failure never does.
* `STEP_UP_REQUIRED` opens one PIN prompt shared by concurrent requests. The request is then
  repeated unchanged, with the same `Idempotency-Key`.

### 5. Mobile security (docs/10 §9): done and deferred

Done:

* Certificate pinning on the SubjectPublicKeyInfo SHA-256. Release builds refuse to start
  without HTTPS and at least two pins (live and backup).
* `FLAG_SECURE` on the PIN screens and the payout-account screen.
* Obfuscated release builds with split debug info (built in CI).
* Cleartext HTTP only in debug builds.

Deferred, with owners to decide before the public launch:

* **iOS screenshot protection.** iOS has no `FLAG_SECURE`. The usual approach (a secure text
  field layer, and a cover on the app-switcher snapshot) needs native work and testing on a
  device.
* **Root, jailbreak and emulator signals, and Play Integrity / App Attest on login.** These
  are risk inputs, not blocks (docs/10). They need the API to accept and score an attestation
  token, which it does not yet. Adding only the client half would send data nobody checks.
* **Push by Firebase Installation ID.** firebase_messaging 17 deprecates the token API in
  favour of FID registration. The API's FCM adapter sends to registration tokens, so the app
  uses the token API on purpose. Both sides move together later.

### 6. What stays in the web app

Organisers use the mobile app to:

* invite members, submit an Ekub for review and start it;
* post announcements;
* see the dashboard.

Rule editing, member positions, reports and adding payout accounts (with the name check and
the cool-down explained) stay in the web app; the mobile screens say so. The organiser
dashboard response has no schema in the contract yet. The app shows it as labelled values
until it gets one.

## Contract fix found by the app

The app's live test, run against the API, found that `GET /auth/sessions` and
`GET /auth/devices` returned `{ data: [...] }` while the contract documents a bare array. The
web Security page was typed from the contract and would have failed on the real answer. The
API now returns the documented array, and the auth e2e test asserts the shape. Every other
unpaginated list already returned a bare array.

## Consequences

* The client is plain Dart the team can read and debug. The generator is ours to maintain
  (under 500 lines, with tests).
* Amharic text was written for this release and needs a native speaker's review. A test keeps
  the two languages' keys identical, and another checks that every mapped error code exists in
  `error-codes.json`.
* CI (`.github/workflows/mobile.yml`) checks formatting, runs analyze and the tests, confirms
  the client matches the contract, and builds an obfuscated release APK.
