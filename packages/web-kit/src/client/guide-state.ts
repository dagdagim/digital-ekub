/** Which screens' guides someone has seen, kept in this browser only. */
export interface GuideState {
  off: boolean;
  seen: string[];
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export const GUIDE_KEY = 'ekub-guide';

export function readGuide(store: Store): GuideState {
  try {
    const v = JSON.parse(store.getItem(GUIDE_KEY) ?? '{}') as Partial<GuideState> | null;
    return {
      off: v?.off === true,
      seen: Array.isArray(v?.seen) ? v.seen.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return { off: false, seen: [] };
  }
}

export function writeGuide(store: Store, next: GuideState): void {
  try {
    store.setItem(GUIDE_KEY, JSON.stringify(next));
  } catch {
    // Private browsing: the guide simply shows again next time.
  }
}

export interface GuideStep {
  /** CSS selector of what the step points at; without one the step stands in the middle. */
  target?: string;
  title: string;
  body: string;
}

export interface Guide {
  id: string;
  /** Path of the screen; `*` stands for one segment (`/ekubs/*`). */
  path: string;
  steps: GuideStep[];
}

/** The guide for a path: an exact screen (`/ekubs/new`) wins over a pattern (`/ekubs/*`). */
export function guideFor(guides: Guide[], pathname: string): Guide | null {
  const exact = guides.find((g) => g.path === pathname);
  if (exact) return exact;
  const parts = pathname.split('/');
  return (
    guides.find((g) => {
      const want = g.path.split('/');
      return want.length === parts.length && want.every((w, i) => w === '*' || w === parts[i]);
    }) ?? null
  );
}
