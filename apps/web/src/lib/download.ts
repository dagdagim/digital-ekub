/**
 * Saves a file from a short-lived storage link. The link answers with `Content-Disposition:
 * attachment`, so following it saves the file and the page stays where it is. A plain link click
 * is used rather than a new window: some browsers and in-app viewers have no `window.open`
 * (it fails with "window.open is not a function") or block it as a pop-up.
 */
export function downloadFrom(url: string, filename?: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  if (filename) a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
