# Digital Ekub web app

The web app for customers and organizers is a functional layer: the design team styles it later
(docs/16, Phase 6).

Customers use it to:

- register and sign in with phone and PIN;
- join Ekubs, pay or record contributions and confirm payouts;
- read notifications and raise disputes;
- manage their profile, verification, payout accounts, sessions and plan.

Organizers also get a dashboard, an outstanding-payments view and CSV reports.

## Run locally

1. Start the API **and the worker**. The worker sends the SMS codes.

   ```sh
   pnpm --filter @digital-ekub/api start
   pnpm --filter @digital-ekub/api start:worker
   ```

   With `NODE_ENV=development` and `SMS_PROVIDER=sink`, SMS codes are kept in Redis and can be
   read at `GET /api/v1/dev/sms-sink?phone=…`. The web app never forwards that path.

2. Configure and start the web app:

   ```sh
   cp apps/web/.env.example apps/web/.env.local
   pnpm --filter @digital-ekub/web dev
   ```

3. Open http://localhost:3200 and create an account.

## How it works

- **`src/app/bff/auth/[step]`**: the sign-in steps. These are login, register, verify,
  complete-registration, pin-reset, complete-pin-reset and logout.
  - Tokens, the device id and the registration or PIN-reset continuation token live in
    httpOnly cookies.
- **`src/app/bff/[...path]`**: forwards `/bff/api/v1/*` to the API, with these limits:
  - no staff, development, health, webhook or token endpoints;
  - CSRF checks;
  - single-flight token refresh.
- **`src/generated/api.d.ts`**: types generated from the API contract.
  - `useApi` and `useCommand` (`src/lib/api.ts`) are typed by path, so mistakes fail to compile.
- **`src/generated/operations.json`**: the customer operations. Action forms are generated from
  their request schemas.
  - `src/lib/operations.ts` maps the API's `allowedActions` to operations.
- **`src/lib/schemas.ts`**: Zod schemas for sign-in (phone normalised to `+251…`, PIN, SMS code).
- **`packages/web-kit`**: the session handling and form builder shared with the admin portal.

See ADR 0006 for the decisions.

After an API change:

```sh
pnpm contracts:generate
pnpm --filter @digital-ekub/web api:generate
```

## Checks

```sh
pnpm --filter @digital-ekub/web typecheck
pnpm --filter @digital-ekub/web lint
pnpm --filter @digital-ekub/web test
pnpm --filter @digital-ekub/web build
```

### Smoke test

The smoke test runs against a running API, worker and web app. It covers:

- registering a throwaway customer;
- the main API calls;
- the forwarding limits and CSRF;
- PIN step-up;
- signing out and back in;
- a PIN reset.

It prints statuses only: the phone number is masked and the PIN never leaves the process.

```sh
node apps/web/scripts/smoke.mjs
```

## Deploy

```sh
docker build -f apps/web/Dockerfile -t digital-ekub-web .
```

- Set `API_URL` to the API.
- Set `CURRENT_TERMS_VERSION` and `CURRENT_PRIVACY_VERSION` to the API's values.
- Serve the app over TLS.
- Run **one replica**, or use sticky sessions (ADR 0005 §4).
