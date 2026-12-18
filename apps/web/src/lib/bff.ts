import { defineBff } from '@digital-ekub/web-kit/server';

/** Auth steps the BFF performs itself; the page never calls them or sees their tokens. */
const TOKEN_ENDPOINTS =
  /^api\/v1\/auth\/(register|register\/complete|verify-otp|login|login\/device-verified|refresh|logout|pin\/reset|pin\/reset\/complete)$/;

/**
 * The customer BFF: the customer API only. Staff routes, development helpers, health probes and
 * provider webhooks are never reachable through it.
 */
export const bff = defineBff({
  app: 'web',
  secureEnv: 'WEB_COOKIE_SECURE',
  refreshPath: '/api/v1/auth/refresh',
  allow: (path) =>
    !path.startsWith('api/v1/admin/') &&
    !path.startsWith('api/v1/dev/') &&
    !path.startsWith('api/v1/health') &&
    !path.includes('/webhooks/') &&
    !TOKEN_ENDPOINTS.test(path),
});
