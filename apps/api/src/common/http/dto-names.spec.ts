import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Swagger names a component schema after its class. Two classes with the same name collapse into
 * one schema, and the contract then documents the wrong request or response body for one of
 * them (this happened: the fire drill showed the dispute-note fields). Class names must be unique.
 */
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [p] : [];
  });
}

describe('class names', () => {
  it('are unique across the API source', () => {
    const seen = new Map<string, string[]>();
    const root = path.join(__dirname, '../..');
    for (const file of files(root)) {
      for (const m of readFileSync(file, 'utf8').matchAll(/^(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/gm)) {
        seen.set(m[1]!, [...(seen.get(m[1]!) ?? []), path.relative(root, file)]);
      }
    }
    const duplicates = [...seen].filter(([, where]) => where.length > 1);
    expect(duplicates).toEqual([]);
  });
});
