# 15b. Free hosting on Vercel (demo / portfolio)

Companion to [15-deployment-architecture.md](15-deployment-architecture.md), which describes the
container deployment (API pods + BullMQ worker + ClamAV). This page describes the **free** setup
chosen for the demo: everything on Vercel's Hobby plan plus free tiers of managed services.

> Vercel Hobby is for non-commercial use. A real launch that charges fees needs Vercel Pro
> (about $20/month) or the container deployment.

## What runs where

| Piece | Where | Free tier used |
|---|---|---|
| Customer website (`apps/web`) | Vercel project, Next.js | Hobby |
| Staff portal (`apps/admin`) | Vercel project, Next.js | Hobby |
| Customer API (`apps/api`) | Vercel project, one Node function (`api/index.js`) | Hobby, 300 s max per run |
| Admin API (`apps/api`, same code) | Second Vercel project with `ADMIN_ROUTES_ENABLED=true`, used only by the staff portal | Hobby |
| Database | Neon Postgres via the Vercel marketplace, **Postgres 18** (needed for `uuidv7()`) | 100 CU-hours/month, sleeps after 5 min idle |
| Rate limits, cache, token denylist | Upstash Redis via the Vercel marketplace | 500K commands/month |
| Files (ID photos, receipts, PDFs) | Cloudflare R2, two private buckets | 10 GB |
| Push notifications | Firebase Cloud Messaging | free |
| SMS (codes, critical alerts) | smshub.et | paid per SMS |
| Scheduled job run | Upstash QStash schedule, every 15 minutes | 1,000 messages/day |

## How background work runs without a worker (`DEPLOY_TARGET=vercel`)

There is no long-running process on Vercel, so the BullMQ worker is replaced by a
Postgres-backed job table (`serverless_jobs`) using the **same processor classes**:

- **After every changing request** (POST/PUT/PATCH/DELETE) the function keeps running for up to
  25 s after the response (`waitUntil`) and relays the outbox and runs due jobs. OTP SMS and
  notifications therefore go out within seconds, while the database is already awake.
- **Every 15 minutes** QStash calls `POST /api/v1/internal/jobs/run` with
  `Authorization: Bearer $JOBS_RUN_SECRET`. That run enqueues due repeating jobs (round timer,
  reminders, payment and payout polling, monitors), prunes old rows, and works for up to 240 s.
  Timed work can therefore be up to ~15 minutes late. A Vercel Cron (daily, the Hobby maximum)
  calls the same route as a backstop.
- The 15-minute interval keeps Neon inside its free compute: a run every 2 minutes would keep
  the database awake all month (~180 CU-hours).
- Claims use `FOR UPDATE SKIP LOCKED`; retries, backoff, job-id de-duplication and dead letters
  behave as with BullMQ. OTP SMS payloads are encrypted in the table and deleted once sent.

## Upload scanning (`MALWARE_SCANNER=strict`)

ClamAV cannot run on Vercel. Every upload still goes through the full structural inspection
(real type from the bytes, images rebuilt without metadata, PDFs without active content), plus
marker checks for programs, archives and scripts. Customers upload photos (JPEG/PNG) only;
PDFs are refused with `PDF_NOT_ACCEPTED`. This is weaker than an antivirus engine: move back to
clamd before handling real money.

## API projects: environment variables

Set these in each API project (Production). Secrets are entered as Vercel **sensitive**
environment variables; with `DEPLOY_TARGET=vercel` they may be given inline (container
deployments still require secret files).

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DEPLOY_TARGET` | `vercel` |
| `JOBS_RUN_SECRET` | random, 40+ characters |
| `CRON_SECRET` | the same value as `JOBS_RUN_SECRET` (Vercel Cron sends it) |
| `DATABASE_URL` | Neon **pooled** connection string |
| `DATABASE_DIRECT_URL` | Neon direct connection string (used only for migrations at build) |
| `REDIS_CACHE_URL` | Upstash Redis `rediss://` URL |
| `JWT_PRIVATE_KEY_PEM`, `JWT_KEY_ID` | ES256 key (PEM; `\n` escapes are accepted) |
| `HMAC_PEPPER` | random, 32+ characters |
| `FIELD_ENCRYPTION_KEY` | 32 random bytes, base64 |
| `STORAGE_DRIVER` | `s3` |
| `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | R2 API token for the two buckets only |
| `S3_QUARANTINE_BUCKET`, `S3_PRIVATE_BUCKET` | bucket names |
| `MALWARE_SCANNER` | `strict` |
| `SMS_PROVIDER` | `smshub` (sends `POST https://api.smshub.et/api/sms`, numbers as 09…/07…) |
| `SMS_GATEWAY_API_KEY` | the smshub key (sensitive; rotate any key that was ever pasted in chat) |
| `PUSH_PROVIDER`, `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` | `fcm`, Firebase project, service account |
| `TRUST_PROXY_HOPS` | `1` |
| `APP_PUBLIC_URL` | the website's URL |
| `ADMIN_ROUTES_ENABLED` | `false` on the customer API, `true` on the admin API |

The same keys must be identical in both API projects (they share the database and tokens).
Only the customer API gets the QStash schedule and the Vercel Cron.

## Web and admin projects

Root directory `apps/web` / `apps/admin`, framework Next.js (detected). Variables:
`API_URL` (customer API URL for web, admin API URL for admin), `WEB_COOKIE_SECURE` /
`ADMIN_COOKIE_SECURE` = `true`, `CURRENT_TERMS_VERSION`, `CURRENT_PRIVACY_VERSION`,
`UPLOAD_ORIGINS` = the R2 endpoint.

## Order of the first deployment

1. Create Neon (Postgres 18), Upstash Redis, R2 buckets with CORS for the web origin, Firebase.
2. Create the customer API project (root `apps/api`), set variables, deploy (migrations run).
3. Create the admin API project from the same repo and root, `ADMIN_ROUTES_ENABLED=true`.
4. Create the web and admin projects pointing at their API.
5. Create the QStash schedule: every 15 minutes, POST to the customer API's
   `/api/v1/internal/jobs/run`, forwarding `Authorization: Bearer $JOBS_RUN_SECRET`.
6. Seed staff accounts (two-step sign-in required), then smoke-test sign-up, an Ekub, a payment.
