/**
 * Must be imported before anything else in main.ts / worker.ts so auto-instrumentation
 * can patch http, express, pg and ioredis. Disabled when no endpoint/DSN is configured.
 */
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';
import * as Sentry from '@sentry/node';

const service = process.env.OTEL_SERVICE_NAME ?? 'digital-ekub-api';
const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

if (endpoint) {
  const sdk = new NodeSDK({
    serviceName: service,
    traceExporter: new OTLPTraceExporter({ url: `${endpoint.replace(/\/$/, '')}/v1/traces` }),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
        // Never record bodies or headers in spans.
        '@opentelemetry/instrumentation-http': { headersToSpanAttributes: undefined },
      }),
    ],
  });
  sdk.start();
  process.once('SIGTERM', () => void sdk.shutdown());
}

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    release: process.env.APP_VERSION,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    skipOpenTelemetrySetup: !!endpoint,
    beforeSend(event) {
      // Requests may carry PINs/OTPs/tokens: drop bodies, cookies and auth headers.
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers['idempotency-key'];
        }
      }
      return event;
    },
  });
}
