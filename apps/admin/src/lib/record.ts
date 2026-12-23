import { isMoney } from '@digital-ekub/web-kit/ui';
import { ID_LINKS, type Section } from './sections';

type Row = Record<string, unknown>;

export interface RecordLayout {
  /** Short facts, shown first. */
  facts: Row;
  /** Records of other pages this one belongs to. */
  links: Array<{ field: string; href: string }>;
  /** Lists and groups of facts, each with its own heading. */
  parts: Array<[string, unknown]>;
  /** IDs, empty fields and whatever was left out of the parts: kept, but out of the way. */
  technical: Row;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Useful to a technician only. */
const TECHNICAL = /^(version|etag|locale|preferredLocale|timezone|membershipId|.*[hH]ash)$/;
const empty = (v: unknown) =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Sorts a record's fields by how much they help a person decide. Nothing is dropped. */
export function layoutRecord(section: Section, record: Row): RecordLayout {
  const out: RecordLayout = { facts: {}, links: [], parts: [], technical: {} };
  const skip = new Set(['status', section.hero, section.itemViews?.field]);
  for (const [name, value] of Object.entries(record)) {
    if (skip.has(name)) continue;
    const target = ID_LINKS[name];
    if (empty(value) || TECHNICAL.test(name)) out.technical[name] = value;
    else if (typeof value === 'string' && UUID.test(value)) {
      if (target) out.links.push({ field: name, href: `/${target}/${value}` });
      else out.technical[name] = value;
    } else if (typeof value === 'object' && !isMoney(value) && !isPlainList(value)) {
      const shown = prune(value);
      if (!empty(shown)) out.parts.push([name, shown]);
      if (JSON.stringify(shown) !== JSON.stringify(value)) out.technical[name] = value;
    } else out.facts[name] = value;
  }
  // Lists (members, tries) say more than settings do.
  out.parts.sort((a, b) => Number(Array.isArray(b[1])) - Number(Array.isArray(a[1])));
  return out;
}

/** The same value without empty fields and without what only a technician reads. */
function prune(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(prune);
  if (typeof v !== 'object' || v === null || isMoney(v)) return v;
  const kept = Object.entries(v)
    .filter(([name, x]) => !empty(x) && !TECHNICAL.test(name) && !(name === 'id' && typeof x === 'string'))
    .map(([name, x]) => [name, prune(x)] as const)
    .filter(([, x]) => !(typeof x === 'object' && x !== null && Object.keys(x).length === 0));
  return Object.fromEntries(kept);
}

const isPlainList = (v: unknown) => Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object');
