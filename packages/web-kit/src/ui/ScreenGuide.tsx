'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { guideFor, readGuide, writeGuide, type Guide, type GuideStep } from '../client/guide-state';
import { Icon } from './Icon';
import { useWords } from './kit';

const OPEN = 'ekub:guide';
const GAP = 14;

/** The first match that is on screen: the phone's and the desktop's menu can share a selector. */
function find(selector?: string): HTMLElement | null {
  if (!selector) return null;
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    if (el.getClientRects().length > 0) return el;
  }
  return null;
}

/** Steps whose part of the screen is not there right now (no payments yet, say) are left out. */
const present = (steps: GuideStep[]) => steps.filter((s) => !s.target || find(s.target));

/**
 * A short guide to each screen: it opens the first time someone sees the screen, points at the
 * parts that matter one by one, and can be skipped at any step. `GuideButton` opens it again.
 */
export function ScreenGuide({ guides }: { guides: Guide[] }) {
  const pathname = usePathname();
  const guide = guideFor(guides, pathname);
  const [run, setRun] = useState<{ id: string; steps: GuideStep[]; at: number } | null>(null);
  const { t } = useWords();
  const card = useRef<HTMLDivElement>(null);
  const hole = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  const open = useCallback((g: Guide) => {
    const steps = present(g.steps);
    if (steps.length === 0 || document.querySelector('[role="dialog"]')) return false;
    back.current = document.activeElement as HTMLElement | null;
    setRun({ id: g.id, steps, at: 0 });
    return true;
  }, []);

  const close = useCallback((id: string, off = false) => {
    const s = readGuide(localStorage);
    writeGuide(localStorage, { off: off || s.off, seen: [...new Set([...s.seen, id])] });
    setRun(null);
    back.current?.focus?.();
  }, []);

  // First visit: wait until the screen has loaded its data, then open once.
  useEffect(() => {
    setRun(null);
    if (!guide) return;
    const state = readGuide(localStorage);
    if (state.off || state.seen.includes(guide.id)) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      const loading = document.querySelector('main [aria-busy="true"], main .skeleton');
      if (loading && tries < 20) return;
      if (open(guide) || tries >= 20) clearInterval(timer);
    }, 500);
    // Someone who has started filling in the page is not interrupted.
    const stop = () => clearInterval(timer);
    document.addEventListener('input', stop, { once: true });
    return () => {
      stop();
      document.removeEventListener('input', stop);
    };
  }, [guide, open]);

  useEffect(() => {
    const again = () => guide && open(guide);
    window.addEventListener(OPEN, again);
    return () => window.removeEventListener(OPEN, again);
  }, [guide, open]);

  const step = run?.steps[run.at];

  // Keep the light and the card on the target while the page scrolls or changes size.
  useLayoutEffect(() => {
    if (!step) return;
    const el = find(step.target);
    el?.scrollIntoView({ block: 'center' });
    const place = () => {
      const c = card.current;
      const h = hole.current;
      if (!c || !h) return;
      const r = el?.isConnected ? el.getBoundingClientRect() : null;
      const [vw, vh] = [document.documentElement.clientWidth, window.innerHeight];
      h.classList.toggle('none', !r);
      if (!r) {
        c.style.left = `${Math.max(12, (vw - c.offsetWidth) / 2)}px`;
        c.style.top = `${Math.max(12, (vh - c.offsetHeight) / 2)}px`;
        return;
      }
      const top = Math.max(4, r.top - 6);
      const bottom = Math.min(vh - 4, r.bottom + 6);
      const left = Math.max(4, r.left - 6);
      const right = Math.min(vw - 4, r.right + 6);
      Object.assign(h.style, {
        top: `${top}px`,
        left: `${left}px`,
        width: `${right - left}px`,
        height: `${Math.max(0, bottom - top)}px`,
      });
      const fitsBelow = bottom + GAP + c.offsetHeight <= vh - 8;
      const fitsAbove = top - GAP - c.offsetHeight >= 8;
      const y = fitsBelow ? bottom + GAP : fitsAbove ? top - GAP - c.offsetHeight : vh - c.offsetHeight - 12;
      c.style.top = `${y}px`;
      c.style.left = `${Math.min(Math.max(12, left), Math.max(12, vw - c.offsetWidth - 12))}px`;
    };
    place();
    card.current?.querySelector<HTMLElement>('.guide-next')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [step]);

  if (!run || !step) return null;
  const last = run.at === run.steps.length - 1;
  const go = (d: number) => setRun((r) => r && { ...r, at: r.at + d });

  return (
    <div
      className="guide"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close(run.id);
        if (e.key === 'ArrowRight' && !last) go(1);
        if (e.key === 'ArrowLeft' && run.at > 0) go(-1);
        if (e.key !== 'Tab') return;
        const all = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        const edge = e.shiftKey ? all[0] : all.at(-1);
        if (document.activeElement !== edge) return;
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }}
    >
      <div ref={hole} className="guide-hole" />
      <div
        ref={card}
        className="guide-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        aria-describedby="guide-body"
      >
        <h2 id="guide-title">{t(step.title)}</h2>
        <p id="guide-body">{t(step.body)}</p>
        <div className="guide-foot">
          <span
            className="guide-count"
            aria-label={t('Step {n} of {total}', { n: run.at + 1, total: run.steps.length })}
          >
            {run.steps.map((_, i) => (
              <i key={i} className={i === run.at ? 'on' : ''} />
            ))}
          </span>
          {!last && (
            <button type="button" className="ghost" onClick={() => close(run.id)}>
              {t('Skip')}
            </button>
          )}
          {run.at > 0 && (
            <button type="button" className="ghost" onClick={() => go(-1)}>
              {t('Back')}
            </button>
          )}
          <button type="button" className="primary guide-next" onClick={() => (last ? close(run.id) : go(1))}>
            {last ? t('Got it') : t('Next')}
          </button>
        </div>
        <button type="button" className="guide-off" onClick={() => close(run.id, true)}>
          {t('Do not show guides again')}
        </button>
      </div>
    </div>
  );
}

/** Opens the guide of the current screen again. */
export function GuideButton({ guides, label }: { guides: Guide[]; label?: string }) {
  const pathname = usePathname();
  const { t } = useWords();
  if (!guideFor(guides, pathname)) return null;
  return (
    <button
      type="button"
      className="guide-button"
      aria-label={t('Show the guide to this screen')}
      title={t('Show the guide to this screen')}
      onClick={() => window.dispatchEvent(new Event(OPEN))}
    >
      <Icon name="help" />
      <span>{label ?? t('Guide')}</span>
    </button>
  );
}
