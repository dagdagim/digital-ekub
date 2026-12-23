import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guideFor } from '@digital-ekub/web-kit/guide';
import { GUIDES } from '../src/lib/guides';

const app = join(__dirname, '../src/app');

/** `(app)/ekubs/[id]/page.tsx` is the screen `/ekubs/x`. */
const REDIRECTS = ['/i/x'];
const screens = readdirSync(app, { recursive: true, encoding: 'utf8' })
  .filter((f) => /(^|[\\/])page\.tsx$/.test(f))
  .map((f) => relative(app, join(app, f, '..')).split(/[\\/]/))
  .map(
    (parts) =>
      '/' +
      parts
        .filter((p) => p && !p.startsWith('('))
        .map((p) => p.replace(/^\[.*\]$/, 'x'))
        .join('/'),
  );

describe('screen guides', () => {
  it('cover every screen', () => {
    expect(screens.length).toBeGreaterThan(20);
    expect(screens.filter((s) => !REDIRECTS.includes(s) && !guideFor(GUIDES, s))).toEqual([]);
  });

  it('have unique ids and short steps', () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
    for (const g of GUIDES)
      for (const s of g.steps) expect(s.body.length, `${g.id}: ${s.title}`).toBeLessThanOrEqual(170);
  });
});
