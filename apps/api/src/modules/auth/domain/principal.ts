import type { SessionAudience, UserKind } from '@prisma/client';

/** The authenticated caller, attached to the request by AuthGuard. */
export interface Principal {
  userId: string;
  sessionId: string;
  kind: UserKind;
  audience: SessionAudience;
  /**
   * Set when a relative acts for this member (X-On-Behalf-Of, see ProxyAllowed): `userId` is then
   * the member, and this names the signed-in proxy.
   */
  onBehalf?: { proxyUserId: string; relationshipId: string };
}

export const TOKEN_AUDIENCE: Record<SessionAudience, string> = {
  APP: 'app',
  WEB: 'web',
  ADMIN: 'admin',
};

export function audienceFromClaim(aud: string): SessionAudience | null {
  const entry = Object.entries(TOKEN_AUDIENCE).find(([, v]) => v === aud);
  return entry ? (entry[0] as SessionAudience) : null;
}
