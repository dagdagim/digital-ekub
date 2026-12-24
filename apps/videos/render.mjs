/**
 * Renders the videos (or still frames to check them) with Remotion.
 *
 *   node render.mjs how-to-create-ekub                 → out/how-to-create-ekub.mp4
 *   node render.mjs how-to-create-ekub --stills 30,200 → out/stills/how-to-create-ekub-30.png …
 *   node render.mjs all                                → every video
 *   node render.mjs huss-sfx --audio-only              → out/huss-sfx.wav (the sound alone)
 *
 * Uses Playwright's headless Chromium when it is installed (no second browser download), and
 * renders two frames at a time so the machine stays usable.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition, getCompositions } from '@remotion/renderer';

const [id = 'all', ...rest] = process.argv.slice(2);
const stillsArg = rest.indexOf('--stills');
const stills =
  stillsArg >= 0
    ? rest[stillsArg + 1].includes('=')
      ? []
      : rest[stillsArg + 1].split(',').map(Number)
    : null;
const scaleArg = rest.indexOf('--scale');
const scale = scaleArg >= 0 ? Number(rest[scaleArg + 1]) : 1;
const audioOnly = rest.includes('--audio-only');

function playwrightShell() {
  const base = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).find((d) => d.startsWith('chromium_headless_shell-'));
  if (!dir) return undefined;
  for (const sub of readdirSync(join(base, dir))) {
    const exe = join(base, dir, sub, 'chrome-headless-shell.exe');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const browserExecutable = process.env.REMOTION_BROWSER ?? playwrightShell();
const serveUrl = await bundle({ entryPoint: join(import.meta.dirname, 'src/index.ts') });
// "a,b" renders several; with --stills "a=30,200;b=50" each gets its own frames.
const perId = new Map();
if (stillsArg >= 0 && rest[stillsArg + 1].includes('=')) {
  for (const part of rest[stillsArg + 1].split(';')) {
    const [k, v] = part.split('=');
    perId.set(k, v.split(',').map(Number));
  }
}
const ids =
  id === 'all'
    ? (await getCompositions(serveUrl, { browserExecutable })).map((c) => c.id)
    : perId.size
      ? [...perId.keys()]
      : id.split(',');

mkdirSync(join(import.meta.dirname, 'out/stills'), { recursive: true });
for (const one of ids) {
  const composition = await selectComposition({ serveUrl, id: one, browserExecutable });
  if (stills) {
    for (const frame of perId.get(one) ?? stills) {
      const output = join(import.meta.dirname, `out/stills/${one}-${frame}.png`);
      await renderStill({ composition, serveUrl, output, frame, scale, browserExecutable });
      console.log(`still ${output}`);
    }
    continue;
  }
  const output = join(import.meta.dirname, `out/${one}.${audioOnly ? 'wav' : 'mp4'}`);
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: audioOnly ? 'wav' : 'h264',
    crf: audioOnly ? undefined : 23,
    concurrency: 2,
    scale,
    outputLocation: output,
    browserExecutable,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) (console.log(`${one}: ${pct}%`), (last = pct));
    },
  });
  console.log(`video ${output}`);
}
