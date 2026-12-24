/** A referral code as the API hands it out; anything else in ?ref= is ignored. */
export const REF_CODE = /^[A-Za-z0-9_-]{1,60}$/;

/** The ?ref= of a shared link, when it looks like a referral code. */
export function refFrom(value: string | null | undefined): string | undefined {
  return value && REF_CODE.test(value) ? value : undefined;
}

/** A public Ekub's link carrying the sharer's referral code. */
export function ekubShareLink(origin: string, ekubId: string, code?: string): string {
  const url = new URL(`/discover/${encodeURIComponent(ekubId)}`, origin);
  if (code && REF_CODE.test(code)) url.searchParams.set('ref', code);
  return url.toString();
}

/** Opens Telegram's share sheet with the link and a line of text. */
export function telegramShare(link: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
}

/** Only Telegram's own share address is ever used as a link from the API. */
export const isTelegramShare = (url: unknown): url is string =>
  typeof url === 'string' && url.startsWith('https://t.me/share/url?');
