import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const csv = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

/** Money amount in config, e.g. "10.00" (two decimal places, never a float). */
const decimal = z.string().regex(/^\d{1,13}\.\d{2}$/, 'decimal with two places, e.g. 10.00');
const santim = (v: string): bigint => BigInt(v.replace('.', ''));

/**
 * Typed, validated configuration. The process refuses to boot on any error.
 * Secrets are either given inline (local/test only) or resolved from files under SECRETS_DIR.
 */
export const configSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    /**
     * `container`: API + long-running BullMQ worker (docs/12). `vercel`: serverless functions only;
     * background jobs are kept in Postgres and run after requests and on a schedule (JOBS_RUN_SECRET).
     */
    DEPLOY_TARGET: z.enum(['container', 'vercel']).default('container'),
    /** Bearer secret for the scheduled job run endpoint (DEPLOY_TARGET=vercel). */
    JOBS_RUN_SECRET: z.string().min(32).optional(),
    /** Vercel Cron's own bearer (daily backstop run); accepted alongside JOBS_RUN_SECRET. */
    CRON_SECRET: z.string().min(32).optional(),

    /** Telegram bot token from @BotFather. Unset: the bot is off and the app does not offer it. */
    TELEGRAM_BOT_TOKEN: z
      .string()
      .regex(/^\d{5,15}:[A-Za-z0-9_-]{30,64}$/)
      .optional(),
    /** The bot's username, without @ (for t.me links). */
    TELEGRAM_BOT_USERNAME: z
      .string()
      .regex(/^[A-Za-z0-9_]{5,32}$/)
      .optional(),
    /** Telegram sends this back in X-Telegram-Bot-Api-Secret-Token on every webhook call. */
    TELEGRAM_WEBHOOK_SECRET: z
      .string()
      .regex(/^[A-Za-z0-9_-]{32,256}$/)
      .optional(),

    /**
     * One-time code for creating the first SUPER_ADMIN at the admin portal's /setup page.
     * Works only while no active SUPER_ADMIN exists; remove it once the account is made.
     */
    STAFF_SETUP_TOKEN: z
      .string()
      .regex(/^\S{24,256}$/, 'at least 24 characters, no spaces')
      .optional()
      .or(z.literal('').transform(() => undefined)),

    DATABASE_URL: z.string().url(),
    /** BullMQ Redis; not used when DEPLOY_TARGET=vercel. */
    REDIS_QUEUE_URL: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    REDIS_CACHE_URL: z.string().url(),

    SECRETS_DIR: z.string().default('.secrets'),
    /** PEM (PKCS#8) ES256 private key for access tokens. Inline only outside production. */
    JWT_PRIVATE_KEY_PEM: z.string().optional(),
    JWT_PRIVATE_KEY_FILE: z.string().default('jwt-es256.pem'),
    JWT_KEY_ID: z.string().min(1).default('dev-1'),
    JWT_ISSUER: z.string().default('digital-ekub'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),

    /** Pepper for HMAC of OTP codes, invitation codes and lookup hashes. */
    HMAC_PEPPER: z.string().optional(),
    HMAC_PEPPER_FILE: z.string().default('hmac-pepper'),

    /** 32-byte base64 AES-256-GCM key for field-level encryption (KMS-wrapped in production). */
    FIELD_ENCRYPTION_KEY: z.string().optional(),
    FIELD_ENCRYPTION_KEY_FILE: z.string().default('field-key'),

    OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(10).default(60),

    PIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
    PIN_LOCK_MINUTES: z.coerce.number().int().min(1).default(30),

    SESSION_APP_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    SESSION_WEB_HOURS: z.coerce.number().int().min(1).max(48).default(12),
    SESSION_ADMIN_HOURS: z.coerce.number().int().min(1).max(12).default(8),
    /**
     * A rotated refresh token presented again within this many seconds, while its replacement is
     * still unused, gets that same replacement back: parallel requests, or a reply lost on a weak
     * network, are not an attack. Later, or once the replacement was used, it is reuse: the
     * session ends. 0 turns the allowance off.
     */
    REFRESH_REUSE_GRACE_SECONDS: z.coerce.number().int().min(0).max(3600).default(300),
    STEP_UP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
    NEW_DEVICE_PAYOUT_HOLD_HOURS: z.coerce.number().int().min(0).default(48),

    /** Allowed Ethiopian mobile prefixes after +251 (first digits of the national number). */
    // prefault, not default: zod 4 returns a default as-is, so '9,7' must go through the csv transform.
    PHONE_ALLOWED_PREFIXES: csv.prefault('9,7'),

    /** `smshub`: smshub.et (SMS_GATEWAY_URL optional, defaults to https://api.smshub.et). */
    SMS_PROVIDER: z.enum(['sink', 'http', 'smshub']).default('sink'),
    /** Generic HTTP SMS aggregator (docs/12 §5.1). The API key is read from SECRETS_DIR. */
    SMS_GATEWAY_URL: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    SMS_GATEWAY_API_KEY_FILE: z.string().default('sms-gateway-key'),
    /** Inline SMS key: local use, or DEPLOY_TARGET=vercel (encrypted project environment variable). */
    SMS_GATEWAY_API_KEY: z.string().optional(),
    SMS_SENDER_ID: z.string().min(1).max(11).default('DigitalEkub'),
    /** Push: FCM HTTP v1 with a service account JSON read from SECRETS_DIR, or the dev sink. */
    PUSH_PROVIDER: z.enum(['sink', 'fcm']).default('sink'),
    FCM_PROJECT_ID: z.string().optional(),
    FCM_SERVICE_ACCOUNT_FILE: z.string().default('fcm-service-account.json'),
    /** Inline service account JSON: local use, or DEPLOY_TARGET=vercel. */
    FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
    /** Quiet hours for non-critical push/SMS in Addis Ababa time, "21-7"; empty disables them. */
    NOTIFICATION_QUIET_HOURS: z
      .string()
      .regex(/^(\d{1,2}-\d{1,2})?$/)
      .default('21-7'),
    /** Alerting (docs/14 §2). Without a webhook, alerts are logged at error level only. */
    ALERT_WEBHOOK_URL: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    SMS_HOURLY_ALERT_THRESHOLD: z.coerce.number().int().min(1).default(500),
    OPS_STUCK_PAYMENT_MINUTES: z.coerce.number().int().min(5).default(30),
    OPS_NEEDS_REVIEW_ALERT_COUNT: z.coerce.number().int().min(1).default(10),
    OPS_WEBHOOK_FORGERY_ALERT_COUNT: z.coerce.number().int().min(1).default(5),
    // Provider callbacks per source IP per minute. Providers deliver from few addresses: size it to
    // the expected burst (docs/13 §7 targets 200/s, i.e. 12000) before go-live.
    WEBHOOK_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).max(60_000).default(600),
    OPS_RECON_UNRESOLVED_HOURS: z.coerce.number().int().min(1).default(48),
    DISPUTE_SLA_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    DISPUTE_MAX_OPEN_PER_USER: z.coerce.number().int().min(1).max(50).default(5),
    REPORT_RETENTION_HOURS: z.coerce.number().int().min(1).max(720).default(72),

    /** Versions of the legal documents users must accept at registration. */
    CURRENT_TERMS_VERSION: z.string().min(1).default('2026-12-01'),
    CURRENT_PRIVACY_VERSION: z.string().min(1).default('2026-12-01'),

    /** Public web origin used to build invitation links. */
    APP_PUBLIC_URL: z.string().url().default('http://localhost:3200'),

    /** Object storage. `memory` exists only for the automated test suite. */
    STORAGE_DRIVER: z.enum(['s3', 'memory']).default('s3'),
    S3_ENDPOINT: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    S3_REGION: z.string().default('us-east-1'),
    S3_FORCE_PATH_STYLE: bool,
    /** Inline credentials for local S3 storage only; production uses the workload identity. */
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_QUARANTINE_BUCKET: z.string().min(3).default('ekub-quarantine'),
    S3_PRIVATE_BUCKET: z.string().min(3).default('ekub-private'),
    FILE_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(50 * 1024 * 1024)
      .default(10 * 1024 * 1024),

    /**
     * `clamd` for container deploys. `strict` (marker checks, no antivirus engine; customers send
     * PDFs only as payment receipts or dispute evidence) for DEPLOY_TARGET=vercel, where no daemon can run. `signature` (EICAR-only)
     * is for local development and tests.
     */
    MALWARE_SCANNER: z.enum(['clamd', 'strict', 'signature']).default('clamd'),
    CLAMD_HOST: z.string().default('localhost'),
    CLAMD_PORT: z.coerce.number().int().min(1).max(65535).default(3310),

    KYC_MIN_AGE_YEARS: z.coerce.number().int().min(16).max(21).default(18),
    /**
     * The full ID check must include the live face check (the app's moves, followed live). Off:
     * the three face photos (straight, left, right) of older apps and the web handoff are still
     * accepted, and reviewers see that no live check was done.
     */
    KYC_LIVENESS_REQUIRED: bool,
    PAYOUT_ACCOUNT_COOLDOWN_HOURS: z.coerce.number().int().min(0).default(72),
    PAYOUT_ACCOUNT_MAX: z.coerce.number().int().min(1).max(20).default(5),
    ACCOUNT_DELETION_COOLING_DAYS: z.coerce.number().int().min(1).default(14),

    /** Ekub limits (open decision D-21 — placeholders until business sign-off). */
    EKUB_MIN_CONTRIBUTION: decimal.default('10.00'),
    EKUB_MAX_CONTRIBUTION: decimal.default('500000.00'),
    EKUB_MAX_LATE_FEE_BPS: z.coerce.number().int().min(0).max(10_000).default(1000),
    EKUB_RULE_CHANGE_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    EKUB_ORGANIZER_EARLY_POSITION_ALLOWED: bool,
    /** Entitlements when the user has no paid subscription (FREE tier, D-22). */
    FREE_PLAN_MAX_ACTIVE_GROUPS: z.coerce.number().int().min(1).default(3),
    FREE_PLAN_MAX_MEMBERS: z.coerce.number().int().min(2).max(500).default(50),
    APPLICATION_MAX_OPEN: z.coerce.number().int().min(1).max(50).default(5),
    APPLICATION_TTL_DAYS: z.coerce.number().int().min(1).max(60).default(14),

    ADMIN_ROUTES_ENABLED: bool,
    CORS_ORIGINS: csv,
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),

    CUSTODY_ENABLED: bool,
    CUSTODY_AUTHORISATION_REF: z.string().optional(),
    PUBLIC_EKUB_ENABLED: bool,
    /**
     * Ekubs whose members transfer to the company's own account outside the app, each payment
     * confirmed by Finance staff. The company still holds members' money: needs docs/17 D-01/D-03.
     */
    COMPANY_ACCOUNT_EKUBS_ENABLED: bool,
    SANDBOX_PROVIDER_ENABLED: bool,
    PAYMENT_PROVIDERS_ENABLED: csv,

    /** Payments and payouts (docs/07, docs/09). Amounts are ETB decimal strings. */
    PAYMENT_EXPIRY_HOURS: z.coerce.number().int().min(1).max(72).default(24),
    WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(900).default(300),
    PAYOUT_DUAL_APPROVAL_THRESHOLD: decimal.default('50000.00'),
    PAYOUT_L2_KYC_THRESHOLD: decimal.default('20000.00'),
    PAYOUT_CONFIRMATION_SLA_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    ATTESTATION_ESCALATION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    /** VAT on subscription invoices in basis points (open decision D-11: 0 until confirmed). */
    SUBSCRIPTION_VAT_BPS: z.coerce.number().int().min(0).max(5000).default(0),

    SENTRY_DSN: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    OTEL_EXPORTER_OTLP_ENDPOINT: z
      .string()
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    APP_VERSION: z.string().default('0.0.0-dev'),
  })
  .superRefine((c, ctx) => {
    const prod = c.NODE_ENV === 'production';
    // Container deploys read secrets from mounted files only. Vercel has no files: its encrypted
    // project environment variables are the secret store there.
    const filesOnly = prod && c.DEPLOY_TARGET === 'container';
    if (c.DEPLOY_TARGET === 'container' && !c.REDIS_QUEUE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['REDIS_QUEUE_URL'],
        message: 'required when DEPLOY_TARGET=container',
      });
    }
    if (c.TELEGRAM_BOT_TOKEN && (!c.TELEGRAM_BOT_USERNAME || !c.TELEGRAM_WEBHOOK_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TELEGRAM_WEBHOOK_SECRET'],
        message: 'the Telegram bot needs TELEGRAM_BOT_USERNAME and TELEGRAM_WEBHOOK_SECRET too',
      });
    }
    if (c.DEPLOY_TARGET === 'vercel' && !c.JOBS_RUN_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JOBS_RUN_SECRET'],
        message: 'required when DEPLOY_TARGET=vercel',
      });
    }
    if (filesOnly && c.JWT_PRIVATE_KEY_PEM) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_PRIVATE_KEY_PEM'],
        message: 'inline keys are not allowed in production',
      });
    }
    if (filesOnly && c.FIELD_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIELD_ENCRYPTION_KEY'],
        message: 'inline secrets are not allowed in production',
      });
    }
    for (const key of ['SMS_GATEWAY_API_KEY', 'FCM_SERVICE_ACCOUNT_JSON'] as const) {
      if (filesOnly && c[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'inline secrets are not allowed in production',
        });
      }
    }
    if (filesOnly && c.HMAC_PEPPER) {
      ctx.addIssue({
        code: 'custom',
        path: ['HMAC_PEPPER'],
        message: 'inline secrets are not allowed in production',
      });
    }
    if (prod && c.SMS_PROVIDER === 'sink') {
      ctx.addIssue({
        code: 'custom',
        path: ['SMS_PROVIDER'],
        message: 'the SMS sink cannot run in production',
      });
    }
    if (c.SMS_PROVIDER === 'http' && !c.SMS_GATEWAY_URL) {
      ctx.addIssue({ code: 'custom', path: ['SMS_GATEWAY_URL'], message: 'required when SMS_PROVIDER=http' });
    }
    if (prod && c.PUSH_PROVIDER === 'sink') {
      ctx.addIssue({
        code: 'custom',
        path: ['PUSH_PROVIDER'],
        message: 'the push sink cannot run in production',
      });
    }
    if (c.PUSH_PROVIDER === 'fcm' && !c.FCM_PROJECT_ID) {
      ctx.addIssue({ code: 'custom', path: ['FCM_PROJECT_ID'], message: 'required when PUSH_PROVIDER=fcm' });
    }
    if (prod && (c.SANDBOX_PROVIDER_ENABLED || c.PAYMENT_PROVIDERS_ENABLED.includes('SANDBOX'))) {
      ctx.addIssue({
        code: 'custom',
        path: ['SANDBOX_PROVIDER_ENABLED'],
        message: 'sandbox payment provider is forbidden in production',
      });
    }
    if (c.STORAGE_DRIVER === 'memory' && c.NODE_ENV !== 'test') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'in-memory storage is only for the test suite',
      });
    }
    if ((prod || c.NODE_ENV === 'staging') && c.MALWARE_SCANNER === 'signature') {
      ctx.addIssue({
        code: 'custom',
        path: ['MALWARE_SCANNER'],
        message: 'the EICAR-only scanner cannot run outside development',
      });
    }
    if (
      (prod || c.NODE_ENV === 'staging') &&
      c.DEPLOY_TARGET === 'container' &&
      c.MALWARE_SCANNER !== 'clamd'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['MALWARE_SCANNER'],
        message: 'container deploys must scan uploads with clamd',
      });
    }
    if (c.DEPLOY_TARGET === 'vercel' && c.MALWARE_SCANNER === 'clamd') {
      ctx.addIssue({
        code: 'custom',
        path: ['MALWARE_SCANNER'],
        message: 'no clamd daemon can run on Vercel: use strict',
      });
    }
    if (filesOnly && c.S3_SECRET_ACCESS_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['S3_SECRET_ACCESS_KEY'],
        message: 'inline secrets are not allowed in production',
      });
    }
    if (santim(c.EKUB_MIN_CONTRIBUTION) > santim(c.EKUB_MAX_CONTRIBUTION)) {
      ctx.addIssue({
        code: 'custom',
        path: ['EKUB_MIN_CONTRIBUTION'],
        message: 'minimum contribution exceeds the maximum',
      });
    }
    if (c.CUSTODY_ENABLED && !c.CUSTODY_AUTHORISATION_REF) {
      ctx.addIssue({
        code: 'custom',
        path: ['CUSTODY_AUTHORISATION_REF'],
        message: 'custody requires a recorded legal authorisation reference',
      });
    }
  });

export type AppConfig = z.infer<typeof configSchema>;
