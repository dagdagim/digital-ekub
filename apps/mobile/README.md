# Digital Ekub — mobile app (Flutter)

The Android and iOS app for members and organisers (Phase 6, docs/16). This is the functional
layer. The design team adds the visual design on top; the theme in `lib/app/app.dart` is a
placeholder.

## Run it

```powershell
cd apps/mobile
flutter pub get
# Android emulator against a local API (10.0.2.2 is the host machine):
flutter run --dart-define=API_URL=http://10.0.2.2:3000
```

| `--dart-define`                 | Meaning                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `API_URL`                       | API base URL, without `/api/v1`. Release builds refuse anything but `https://`.                   |
| `API_PINS`                      | Comma-separated base64 SHA-256 pins of the API's SubjectPublicKeyInfo. Release builds need 2+.    |
| `TERMS_VERSION`, `PRIVACY_VERSION` | The versions the customer accepts when registering (default `2026-12-01`).                    |
| `APP_VERSION`                   | Sent with the device on sign-in.                                                                  |
| `FCM_API_KEY`, `FCM_APP_ID`, `FCM_SENDER_ID`, `FCM_PROJECT_ID` | Firebase push. Without them push is off and screens refresh when opened. |

A pin for a host (run it for the live key and for the backup key):

```sh
openssl s_client -connect api.example.et:443 -servername api.example.et </dev/null \
  | openssl x509 -pubkey -noout | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary | base64
```

Release builds are obfuscated, with symbols kept apart for crash reports:

```powershell
flutter build apk --release --obfuscate --split-debug-info=build/symbols --dart-define=API_URL=https://... --dart-define=API_PINS=PRIMARY,BACKUP
```

The release signing key is not in the repository. `android/app/build.gradle.kts` still signs
release builds with the debug key until the release pipeline provides one.

## Layout

```
lib/
  main.dart                  boot: configuration, keystore, installation id, saved session
  app/                       env, providers (Dio stack, API, session), router, app widget
  core/
    auth/                    tokens in the keystore, installation id
    net/                     auth interceptor, read cache, idempotent commands, ApiProblem
    push/                    FCM (pushes are a hint to refetch)
    security/                certificate pinning, FLAG_SECURE screens
  features/<feature>/        screens; features/data.dart holds the read providers
  shared/                    error-code messages, money and date formatting, common widgets
  l10n/                      app_am.arb, app_en.arb (+ generated AppLocalizations)
packages/api_client/         typed client GENERATED from packages/api-contracts (see its tool/)
test/                        unit, widget and (opt-in) live API tests
```

## How it behaves

- **Sign-in:** phone + PIN. A new phone also confirms an SMS code. Registration and PIN reset
  are phone → SMS code → PIN. Tokens are kept only in the keystore (`flutter_secure_storage`,
  first unlock, this device only); nothing sensitive goes to shared preferences or logs.
- **Session:** the interceptor refreshes the token pair once for all concurrent requests
  (the refresh token rotates, and reusing an old one revokes the session). A revoked session
  signs the customer out. Being offline never does.
- **Step-up:** operations marked `x-step-up` answer `STEP_UP_REQUIRED`. The app asks for the
  PIN once and repeats the request unchanged.
- **Money commands** (pay, record an outside payment, confirm a payment or payout, join, leave,
  start an Ekub) need a connection and are never queued. Each gets an `Idempotency-Key` that is
  kept in the keystore until the API has decided. A retry after a lost answer, even after a
  restart, reuses the key, so it can't be applied twice.
- **Offline reads:** the last good answer of each read is kept in app-private storage and
  shown with an offline banner when the API cannot be reached. Signing out clears it.
- **Buttons** come from each resource's `allowedActions`: the API decides what is possible.
- **Screenshots** are blocked on the PIN screens and on payout accounts (Android
  `FLAG_SECURE`).
- **Languages:** Amharic (default) and English. The Amharic text needs a native speaker's
  review before release.

## Tests

```powershell
flutter analyze
flutter test                                    # unit + widget tests (fake API)
cd packages/api_client; dart test               # generator, and "client matches the contract"
```

The live test runs the real HTTP stack against a local API with the development SMS sink and
the worker running. It registers a throwaway phone number with a random PIN:

```powershell
$env:EKUB_LIVE_API='http://localhost:3000'; flutter test test/live
```

## Regenerating the API client

After the contract changes (`pnpm contracts:generate` at the repository root):

```powershell
cd packages/api_client; dart run tool/generate.dart
```

`dart test` fails while the client is out of date.
