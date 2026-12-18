/** What a person may paste to join: a short code, a link token, or the whole invitation link. */
export type InvitationSecret = { code: string } | { token: string };

/** Short codes are 8 characters shown as XXXX-XXXX (API invitations.service uniqueCode). */
const CODE = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i;

export function invitationSecret(input: string): InvitationSecret | null {
  const text = input.trim();
  if (!text) return null;
  const link = /\/i\/([A-Za-z0-9_-]{16,})\/?(?:[?#].*)?$/.exec(text);
  if (link) return { token: link[1]! };
  if (CODE.test(text)) return { code: text.toUpperCase() };
  return /^[A-Za-z0-9_-]{16,}$/.test(text) ? { token: text } : null;
}

/** The fragment the /i/<token> link forwards to: fragments never reach a server or its logs. */
export const TOKEN_FRAGMENT = 't=';
