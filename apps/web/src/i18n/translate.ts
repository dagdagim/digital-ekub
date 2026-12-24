import { am } from './am';
import type { Locale } from './locale';
import { om } from './om';

/**
 * Gettext-style: the English sentence is the key, so every word map in the code keeps working
 * when its value is passed through t(). A sentence with no translation yet shows in English.
 * `{name}` placeholders are filled from vars.
 */
const TABLES: Record<Locale, Readonly<Record<string, string>> | null> = { en: null, am, om };

export type Vars = Record<string, string | number>;

export function translate(locale: Locale, text: string, vars?: Vars): string {
  const s = TABLES[locale]?.[text] ?? text;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Marks a sentence written outside a component (a word map) so the coverage test finds it. */
export const msg = (text: string): string => text;
