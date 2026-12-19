/**
 * Where to go after sign-in: the `next` value of the sign-in link, if it is a page of this site,
 * otherwise the home page. The value comes from the link, so anyone can write it. It is resolved
 * the way the browser will resolve it and only the path is kept: checking the text is not enough,
 * because browsers drop tabs and newlines ("/<tab>/evil.example" is "//evil.example").
 */
export function nextPath(search: string, origin: string): string {
  const next = new URLSearchParams(search).get('next');
  if (!next?.startsWith('/')) return '/';
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return '/';
  }
  const path = url.pathname + url.search + url.hash;
  // "/.//evil.example" resolves here, but its path alone would lead away.
  return url.origin === origin && !path.startsWith('//') ? path : '/';
}
