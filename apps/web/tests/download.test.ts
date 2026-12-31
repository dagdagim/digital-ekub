import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadFrom } from '@/lib/download';

describe('downloadFrom', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('saves the file through a link click, never a new window', () => {
    const clicked: Array<Record<string, unknown>> = [];
    const a: Record<string, unknown> = {
      style: {},
      click() {
        clicked.push({ href: a.href, download: a.download, rel: a.rel });
      },
      remove: vi.fn(),
    };
    vi.stubGlobal('document', {
      createElement: (tag: string) => (tag === 'a' ? a : null),
      body: { appendChild: vi.fn() },
    });
    // Some browsers and in-app viewers have no window.open at all.
    vi.stubGlobal('window', { open: undefined });

    downloadFrom('https://files.test/s1?sig=x', 'signed-agreement.pdf');

    expect(clicked).toEqual([
      { href: 'https://files.test/s1?sig=x', download: 'signed-agreement.pdf', rel: 'noopener' },
    ]);
    expect(a.remove).toHaveBeenCalled();
  });
});
