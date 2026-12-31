'use client';

import { useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { Icon, useWords } from '@digital-ekub/web-kit/ui';
import { fileHref } from '@/lib/file-links';
import { fillPath, type Operation } from '@/lib/operations';
import type { Section } from '@/lib/sections';
import { ErrorBox, type Row } from './common';

/**
 * One button per file (proof in a dispute): asks for its short-lived link and opens it in a new
 * tab. The tab is opened before the request so pop-up blockers allow it; without one, a link is
 * shown.
 */
export function ItemViews({
  op,
  spec,
  items,
  params,
}: {
  op: Operation;
  spec: NonNullable<Section['itemViews']>;
  items: Row[];
  params: Record<string, string>;
}) {
  const { code, label } = useWords();
  const [busy, setBusy] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  async function view(itemId: string) {
    setError(null);
    setBusy(itemId);
    // Some in-app browsers have no window.open; the link is shown instead.
    const tab = typeof window.open === 'function' ? window.open('', '_blank') : null;
    try {
      const res = await call<{ url?: string }>('GET', fillPath(op.path, { ...params, [spec.param]: itemId }));
      if (!res.url) throw new Error('No link came back for this file.');
      const href = fileHref(res.url);
      if (tab) {
        tab.opener = null;
        tab.location.href = href;
      } else {
        setLinks((l) => ({ ...l, [itemId]: href }));
      }
    } catch (err) {
      tab?.close();
      setError(err);
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="panel" aria-label={label(spec.field)}>
      <div className="panel-head">
        <h2>{label(spec.field)}</h2>
      </div>
      <div className="panel-body">
        <ul className="item-views">
          {items.map((item, i) => {
            const itemId = String(item.id ?? '');
            const name =
              typeof item[spec.label] === 'string' ? code(item[spec.label] as string) : `File ${i + 1}`;
            return (
              <li key={itemId || i}>
                <span>{name}</span>
                {links[itemId] ? (
                  <a href={links[itemId]} target="_blank" rel="noreferrer noopener">
                    Open <Icon name="external" />
                  </a>
                ) : (
                  <button
                    type="button"
                    className="small"
                    onClick={() => void view(itemId)}
                    disabled={!itemId || busy === itemId}
                    aria-label={`Look at ${name}`}
                  >
                    <Icon name="eye" /> {busy === itemId ? 'Opening…' : 'Look'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {error !== null && <ErrorBox error={error} />}
        <p className="muted small-note">Each look is recorded.</p>
      </div>
    </section>
  );
}
