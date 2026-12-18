# Digital Ekub admin portal

Next.js app for staff: KYC, groups, disputes, risk holds, payments, payouts, refunds,
reconciliation, the ledger, fees and plans, configuration, operations (alerts, dead letters,
queues, fire drill), the audit log and reports. Design decisions are in
[ADR 0005](../../docs/adr/0005-admin-portal.md).

## Run locally

1. Start the API with the staff routes enabled (`ADMIN_ROUTES_ENABLED=true`, port 3000).
2. Create a staff account. The command prints a password and an `otpauth://` URI once; add the
   URI to an authenticator app.

   ```sh
   pnpm --filter @digital-ekub/api exec tsx scripts/create-staff.ts --email you@example.et --role SUPER_ADMIN
   ```

3. Configure and start the portal:

   ```sh
   cp apps/admin/.env.example apps/admin/.env.local
   pnpm --filter @digital-ekub/admin dev
   ```

4. Open http://localhost:3100 and sign in with the email, password and authenticator code.

Roles keep duties apart. `SUPER_ADMIN`, for example, cannot review KYC or approve payouts. The
menu shows only the pages your permissions allow.

## How it works

- **`src/app/bff`**: server routes that hold the session in httpOnly cookies and forward
  `/bff/api/v1/admin/*` to the API (CSRF checks, single-flight token refresh).
- **`src/generated/operations.json`**: the staff operations from the API contract, with their
  permissions, step-up and idempotency flags.
- **`src/lib/sections.ts`**: the pages, each built from those operations. Lists, filters, detail
  views and action forms are generated. Actions on a record are discovered automatically.
- **`packages/web-kit`**: the session handling (cookies, CSRF, refresh, proxy), the generic
  form builder, value rendering and the operation generator, shared with the customer web app
  (`apps/web`, ADR 0006). `src/lib/bff.ts` holds the portal's settings: cookie names, the
  refresh endpoint and the `/api/v1/admin/` allow-list.

After an API change:

```sh
pnpm contracts:generate
pnpm --filter @digital-ekub/admin operations:generate
```

## Checks

```sh
pnpm --filter @digital-ekub/admin typecheck
pnpm --filter @digital-ekub/admin lint
pnpm --filter @digital-ekub/admin test
pnpm --filter @digital-ekub/admin build
```

### Smoke test

The smoke test runs against a running API and portal. It needs a staff account, and it prints
statuses only, never secrets:

```sh
SMOKE_EMAIL=… SMOKE_PASSWORD=… SMOKE_TOTP_SECRET=… node apps/admin/scripts/smoke.mjs
```

## Deploy

```sh
docker build -f apps/admin/Dockerfile -t digital-ekub-admin .
```

- Set `API_URL` to the internal API.
- Serve the portal over TLS on an internal hostname.
- Run **one replica**, or use sticky sessions (ADR 0005 §4).
