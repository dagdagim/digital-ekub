import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Request } from 'express';

/**
 * The page a person sees when a browser opens an address the API does not have (most often the
 * API host's bare root). API clients keep their problem+json: only GET/HEAD requests outside
 * /api/ that ask for HTML get this page.
 *
 * Self-contained on purpose: one response, no scripts, no outside hosts, its own strict CSP.
 */

const HEADLINE_FONT = join(__dirname, '..', '..', '..', 'assets', 'fonts', 'ArchivoWide-800.ttf');

let fontFace: string | undefined;
function headlineFontFace(): string {
  if (fontFace === undefined) {
    try {
      const data = readFileSync(HEADLINE_FONT).toString('base64');
      fontFace = `@font-face{font-family:"Archivo Wide";font-weight:800;font-display:swap;src:url(data:font/ttf;base64,${data}) format("truetype")}`;
    } catch {
      fontFace = ''; // Falls back to the system's heavy sans.
    }
  }
  return fontFace;
}

export function wantsNotFoundPage(req: Partial<Pick<Request, 'method' | 'headers'>>, path: string): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (path === '/api' || path.startsWith('/api/')) return false;
  const accept = req.headers?.accept;
  return typeof accept === 'string' && accept.includes('text/html');
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A pen tick, drawn rather than typed. */
const TICK =
  '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5c2 1.2 3.6 3 4.8 5.2C11.5 12 15.6 7.2 20.5 4.5"/></svg>';

const MEMBERS: Array<[string, string]> = [
  ['01', 'Almaz Tesfaye'],
  ['02', 'Dawit Kebede'],
  ['03', 'Hanna Girma'],
  ['04', ''],
  ['05', 'Yonas Alemu'],
  ['06', 'Selam Haile'],
];

const STYLE = `
:root{--gold:#FFC72C;--ink:#16181D;--ink2:rgba(22,24,29,.78);--ink3:rgba(22,24,29,.62);--paper:#FBF7EC;--rule:#D9DEE6;--margin:#E3796D;--pen:#1F4E8C;--red:#B3261E;color-scheme:light dark}
*{box-sizing:border-box;margin:0}
html{background:var(--gold);color:var(--ink);-webkit-text-size-adjust:100%}
body{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;font:400 1.0625rem/1.6 "Archivo",system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Ethiopic",Nyala,sans-serif}
a{color:inherit}
.top{display:flex;align-items:center;gap:.6rem;padding:1.5rem clamp(1.25rem,5vw,3.5rem);font-weight:700;letter-spacing:-.01em;text-decoration:none;width:max-content}
.mark{width:28px;height:28px}
main{flex:1;display:grid;align-items:center;gap:clamp(2.5rem,6vw,5rem);padding:1rem clamp(1.25rem,5vw,3.5rem) 3rem;max-width:72rem;width:100%;margin:0 auto}
@media (min-width:56rem){main{grid-template-columns:1.05fr .95fr}}
.eyebrow{font-size:.78rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--ink3);display:flex;align-items:center;gap:.75rem}
.eyebrow::after{content:"";width:2.25rem;height:1px;background:currentColor}
h1{font-family:"Archivo Wide","Arial Black",system-ui,sans-serif;font-weight:800;font-size:clamp(2.35rem,5.4vw,4.1rem);line-height:1.02;letter-spacing:-.025em;margin:1.1rem 0 1.35rem;max-width:13ch;text-wrap:balance}
.lede{color:var(--ink2);max-width:34rem}
.also{margin-top:.9rem;color:var(--ink3);font-size:.95rem}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem 1.5rem;margin-top:2rem}
.primary{display:inline-flex;align-items:center;gap:.6rem;height:3.25rem;padding:0 1.6rem;border-radius:999px;background:var(--ink);color:#fff;font-weight:600;text-decoration:none;transition:transform .15s ease}
.primary:hover{transform:translateY(-1px)}
.primary svg{width:18px;height:18px;transition:transform .15s ease}
.primary:hover svg{transform:translateX(3px)}
.secondary{font-weight:600;text-underline-offset:.3em;text-decoration-thickness:1px}
a:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.ref{margin-top:2.5rem;font-size:.82rem;color:var(--ink3)}
.ref code{font:500 .82rem ui-monospace,"Cascadia Mono",Consolas,monospace;background:rgba(22,24,29,.08);padding:.15rem .4rem;border-radius:.35rem}
.book{position:relative;justify-self:center;width:min(100%,27rem);transform:rotate(-1.6deg);background:var(--paper);border-radius:3px;box-shadow:0 1px 0 rgba(22,24,29,.06),0 2px 4px rgba(22,24,29,.06),0 28px 50px -24px rgba(22,24,29,.45);padding:1.6rem 1.5rem 1.9rem 3.4rem;color:#2A2D33}
.book::before{content:"";position:absolute;top:0;bottom:0;left:2.4rem;width:1px;background:var(--margin);opacity:.7}
.book header{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;padding-bottom:.7rem;border-bottom:1.5px solid #2A2D33;font-size:.72rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
.book header span:last-child{letter-spacing:.04em;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th{font-size:.68rem;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#6B7079;text-align:left;padding:.75rem .75rem .3rem 0}
th:last-child,td:last-child{text-align:right;width:3rem;padding-right:0}
th:first-child{width:2.4rem}
td{height:2.6rem;border-bottom:1px solid var(--rule);font-family:Georgia,"Times New Roman",serif;font-style:italic;font-size:1.06rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:0}
td:first-child{width:2.4rem;font-family:inherit;font-style:normal;font-size:.8rem;color:#6B7079;font-family:system-ui,sans-serif}
.tick{width:22px;height:22px;fill:none;stroke:var(--pen);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle}
tr.missing td{position:relative}
tr.missing td:nth-child(2) span{position:relative;z-index:0;padding:0 .2rem;font-style:normal;font-family:ui-monospace,"Cascadia Mono",Consolas,monospace;font-size:.92rem;color:#2A2D33}
tr.missing td:nth-child(2) span::before{content:"";position:absolute;z-index:-1;inset:.05em -.15em -.05em;background:rgba(255,199,44,.75);border-radius:2px 6px 3px 5px;transform:skewX(-8deg) scaleX(1);transform-origin:left;animation:mark .7s .35s cubic-bezier(.2,.7,.2,1) both}
tr.missing td:last-child{color:var(--red);font-size:1.35rem;font-weight:700;font-style:normal}
.note{position:absolute;right:1.1rem;bottom:-.25rem;transform:translateY(100%) rotate(-3deg);font:italic 1rem Georgia,serif;color:var(--red);white-space:nowrap}
.note::before{content:"";display:inline-block;width:1.4rem;height:1px;background:currentColor;vertical-align:middle;margin-right:.45rem}
@keyframes mark{from{transform:skewX(-8deg) scaleX(0)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media (prefers-color-scheme:dark){
:root{--ink:#F3F4F6;--ink2:rgba(243,244,246,.78);--ink3:rgba(243,244,246,.6)}
html{background:#121317}
.mark .ring{stroke:#F3F4F6}
.primary{background:var(--gold);color:#16181D}
.eyebrow{color:#FFD457}
.ref code{background:rgba(243,244,246,.1)}
.book{filter:brightness(.95);box-shadow:0 30px 60px -20px rgba(0,0,0,.7)}
.note{color:#FF9B8C}
}
@media (max-width:30rem){.book{padding-left:2.9rem}.book::before{left:2rem}td{font-size:.98rem}}
`;

export function notFoundPage(opts: { homeUrl: string; path: string; host?: string; requestId?: string }): {
  html: string;
  headers: Record<string, string>;
} {
  const style = headlineFontFace() + STYLE;
  const styleHash = createHash('sha256').update(style).digest('base64');
  const home = opts.homeUrl.replace(/\/+$/, '');
  const address = (opts.host ?? '').replace(/[^A-Za-z0-9.:-]/g, '') + opts.path;
  const shown = address.length > 36 ? `${address.slice(0, 35)}…` : address;

  const rows = MEMBERS.map(([no, name]) =>
    name
      ? `<tr><td>${no}</td><td>${name}</td><td>${TICK}</td></tr>`
      : `<tr class="missing"><td>${no}</td><td><span>${escape(shown)}</span></td><td>?</td></tr>`,
  ).join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#FFC72C" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121317" media="(prefers-color-scheme: dark)">
<title>Not in the book · Digital Ekub</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23FFC72C'/%3E%3Ccircle cx='16' cy='17' r='8.5' fill='none' stroke='%2316181D' stroke-width='3' stroke-dasharray='6 3.2'/%3E%3C/svg%3E">
<style>${style}</style>
</head>
<body>
<a class="top" href="${escape(home)}/">
<svg class="mark" viewBox="0 0 28 28" aria-hidden="true"><circle class="ring" cx="14" cy="15" r="10" fill="none" stroke="#16181D" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 4.2"/><circle cx="14" cy="5" r="3.6" fill="#fff" stroke="#16181D" stroke-width="1.6"/></svg>
Digital Ekub
</a>
<main>
<section>
<p class="eyebrow">Error 404</p>
<h1>This address isn’t in the book.</h1>
<p class="lede">You’ve reached the server behind Digital Ekub, the part the app and the website talk to. It has no pages for people. Your Ekubs, payments and turns are on the website and in the app.</p>
<p class="also" lang="am">ይህ ገጽ አልተገኘም። <span lang="om">· Fuulli kun hin argamne.</span></p>
<div class="actions">
<a class="primary" href="${escape(home)}/">Go to Digital Ekub <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
<a class="secondary" href="${escape(home)}/login">Sign in</a>
</div>
${opts.requestId ? `<p class="ref">If a link in the app brought you here, give support this reference: <code>${escape(opts.requestId)}</code></p>` : ''}
</section>
<div class="book" role="img" aria-label="A page of an Ekub book: six members, five have paid; the fourth line holds this address, which is not on the list.">
<header><span>Ekub book</span><span>Round 4 · 2,500 ETB</span></header>
<table><thead><tr><th>No.</th><th>Member</th><th>Paid</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">not on the list</p>
</div>
</main>
</body>
</html>`;

  return {
    html,
    headers: {
      'Content-Security-Policy': `default-src 'none'; style-src 'sha256-${styleHash}'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  };
}
