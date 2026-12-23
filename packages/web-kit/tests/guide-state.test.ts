import { describe, expect, it } from 'vitest';
import { GUIDE_KEY, guideFor, readGuide, writeGuide, type Guide } from '../src/client/guide-state';

const g = (id: string, path: string): Guide => ({ id, path, steps: [{ title: id, body: '' }] });

describe('screen guides', () => {
  it('prefers the exact screen over a pattern', () => {
    const all = [g('ekub', '/ekubs/*'), g('new', '/ekubs/new'), g('edit', '/ekubs/*/edit'), g('home', '/')];
    expect(guideFor(all, '/ekubs/new')?.id).toBe('new');
    expect(guideFor(all, '/ekubs/123')?.id).toBe('ekub');
    expect(guideFor(all, '/ekubs/123/edit')?.id).toBe('edit');
    expect(guideFor(all, '/')?.id).toBe('home');
    expect(guideFor(all, '/nowhere')).toBeNull();
  });

  it('remembers what was seen and survives broken or missing storage', () => {
    const m = new Map<string, string>();
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    expect(readGuide(store)).toEqual({ off: false, seen: [] });
    writeGuide(store, { off: true, seen: ['home'] });
    expect(readGuide(store)).toEqual({ off: true, seen: ['home'] });
    for (const bad of ['{', 'null', '{"seen":3}']) {
      m.set(GUIDE_KEY, bad);
      expect(readGuide(store), bad).toEqual({ off: false, seen: [] });
    }
  });
});
