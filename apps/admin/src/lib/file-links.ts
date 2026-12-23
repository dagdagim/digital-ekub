/**
 * File links from the API. Storage links are absolute and open as they are. Links to encrypted
 * files (ID photos, face scans) are API paths: they open through this portal's proxy, so the
 * request carries the staff session the API checks before it decrypts anything.
 */
export function fileHref(url: string): string {
  return url.startsWith('/api/v1/') ? `/bff${url}` : url;
}
