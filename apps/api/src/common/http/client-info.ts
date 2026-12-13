import type { Request } from 'express';

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export function clientInfo(req: Request & { id?: unknown }): ClientInfo {
  const ua = req.headers['user-agent'];
  return {
    // Express resolves X-Forwarded-For according to the configured trust proxy hops.
    ip: normaliseIp(req.ip),
    userAgent: typeof ua === 'string' ? ua.slice(0, 500) : null,
    requestId: typeof req.id === 'string' ? req.id : null,
  };
}

function normaliseIp(ip: string | undefined): string | null {
  if (!ip) return null;
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

/** The request fields every audit record carries. */
export function clientAudit(client: ClientInfo) {
  return { requestId: client.requestId, ipAddress: client.ip, userAgent: client.userAgent };
}
