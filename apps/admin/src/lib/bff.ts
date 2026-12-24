import { defineBff } from '@digital-ekub/web-kit/server';

/**
 * The admin BFF: only the staff API is reachable, never its token endpoints (the BFF calls
 * those itself).
 */
export const bff = defineBff({
  app: 'admin',
  secureEnv: 'ADMIN_COOKIE_SECURE',
  refreshPath: '/api/v1/admin/auth/refresh',
  allow: (path) =>
    path.startsWith('api/v1/admin/') &&
    !/^api\/v1\/admin\/auth\/(login|refresh|setup|signup|invitation(\/accept)?)$/.test(path),
});
