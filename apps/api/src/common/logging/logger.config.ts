import type { Params } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import type { Options } from 'pino-http';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { AppConfig } from '../../config/config.schema';

/**
 * Paths removed from every log line. Covers request bodies, headers and any
 * object logged by application code. Tested by logging-redaction.spec.ts (SEC-06).
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["idempotency-key"]',
  'res.headers["set-cookie"]',
  '*.pin',
  '*.newPin',
  '*.password',
  '*.otp',
  '*.code',
  '*.totp',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.registrationToken',
  '*.continuationToken',
  '*.codeHash',
  '*.pinHash',
  '*.passwordHash',
  '*.tokenHash',
  '*.documentNumber',
  '*.accountIdentifier',
  '*.rawBody',
  '*.phone',
  '*.phoneE164',
  '*.secret',
  '*.setupCode',
  '*.totpSecret',
  '*.totpUri',
  'pin',
  'password',
  'otp',
  'code',
  'token',
  'refreshToken',
  'accessToken',
  'phone',
  'phoneE164',
  'setupCode',
  'totpSecret',
  'totpUri',
];

/** `stream` lets tests capture log output (SEC-06). */
export function buildLoggerParams(
  config: AppConfig,
  opts: { stream?: DestinationStream; service?: string } = {},
): Params {
  const pretty = config.NODE_ENV === 'development' && !opts.stream;
  const service = opts.service ?? 'api';
  const options: Options = {
    level: config.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    genReqId: (req: IncomingMessage) => {
      const incoming = req.headers['x-request-id'];
      return typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    },
    customProps: () => ({ service, version: config.APP_VERSION }),
    // Never log bodies; only method, url (without query), status, duration.
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url?.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/health') },
    transport: pretty ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
  };
  return { pinoHttp: opts.stream ? [options, opts.stream] : options };
}
