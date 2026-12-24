'use client';

import { useSyncExternalStore } from 'react';
import { useWords } from './kit';
import { Icon, type IconName } from './Icon';
import { parseTheme, THEME_COOKIE, type Theme } from './theme';

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const current = (): Theme => parseTheme(document.documentElement.dataset.theme);

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', color);
  listeners.forEach((l) => l());
}

const CHOICES: Array<{ value: Theme; label: string; icon: IconName }> = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'Auto', icon: 'device' },
];

/** Light, dark, or the device's setting. Light is the default. */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, current, () => 'light' as Theme);
  const { t } = useWords();
  return (
    <div className={`theme-switch ${className ?? ''}`} role="group" aria-label={t('Appearance')}>
      {CHOICES.map((c) => (
        <button
          key={c.value}
          type="button"
          aria-pressed={theme === c.value}
          title={c.value === 'system' ? t('Follow this device') : t(`${c.label} theme`)}
          onClick={() => apply(c.value)}
        >
          <Icon name={c.icon} />
          {t(c.label)}
        </button>
      ))}
    </div>
  );
}
