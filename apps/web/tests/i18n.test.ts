import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { am } from '../src/i18n/am';
import { DISPUTE_TOPICS, FORM_COPY } from '../src/lib/form-copy';
import { GUIDES } from '../src/lib/guides';
import { pickLocale } from '../src/i18n/locale';
import { om } from '../src/i18n/om';
import { translate } from '../src/i18n/translate';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'generated' ? [] : files(p);
    return /\.tsx?$/.test(f) ? [p] : [];
  });
}

/** The theme switch builds these from its choices. */
const BUILT = ['Light', 'Dark', 'Auto', 'Light theme', 'Dark theme', 'Auto theme'];

/**
 * Every sentence the website shows: literals passed to t() or msg() here and in the shared kit,
 * the guides, the form wording and the dispute topics.
 */
function sentences(): Set<string> {
  const found = new Set<string>(BUILT);
  const re = /\b(?:t|msg)\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const f of [
    ...files(join(__dirname, '../src')),
    ...files(join(__dirname, '../../../packages/web-kit/src/ui')),
  ]) {
    for (const m of readFileSync(f, 'utf8').matchAll(re)) found.add(m[2]!.replace(/\\(['"\\])/g, '$1'));
  }
  for (const g of GUIDES) for (const s of g.steps) found.add(s.title).add(s.body);
  for (const [, text] of DISPUTE_TOPICS) found.add(text);
  for (const c of Object.values(FORM_COPY)) {
    if (c.intro) found.add(c.intro);
    if (c.submit) found.add(c.submit);
    for (const f of Object.values(c.fields ?? {})) {
      if (f.label) found.add(f.label);
      if (f.hint) found.add(f.hint);
      for (const [, text] of f.options ?? []) found.add(text);
    }
  }
  return found;
}

describe('website languages', () => {
  const all = sentences();

  it('finds the sentences', () => {
    expect(all.size).toBeGreaterThan(20);
  });

  it.each([
    ['Amharic', am],
    ['Afaan Oromo', om],
  ])('every sentence has %s', (_, table) => {
    const missing = [...all].filter((s) => !(s in table));
    expect(missing).toEqual([]);
  });

  it.each([
    ['Amharic', am],
    ['Afaan Oromo', om],
  ])('%s keeps every {placeholder}', (_, table) => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const broken = Object.entries(table).filter(([en, tr]) => holes(en).join() !== holes(tr).join());
    expect(broken).toEqual([]);
  });

  it('fills placeholders and falls back to English', () => {
    expect(translate('am', 'Notifications, {n} unread', { n: 3 })).toBe('ማሳወቂያዎች፣ 3 ያልተነበቡ');
    expect(translate('om', 'A sentence nobody translated')).toBe('A sentence nobody translated');
  });

  it('picks the cookie, then the browser language, then English', () => {
    expect(pickLocale('om', 'am-ET,am;q=0.9')).toBe('om');
    expect(pickLocale(undefined, 'am-ET,am;q=0.9,en;q=0.8')).toBe('am');
    expect(pickLocale('fr', 'fr-FR')).toBe('en');
  });
});
