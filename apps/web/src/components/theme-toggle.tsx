'use client';

import { startTransition, useOptimistic } from 'react';
import { saveTheme } from '../lib/actions';
import type { Theme } from '../lib/theme';
import { Icon } from './ui/icon';

/** Passe du mode jour au mode nuit, et retour. */
export function ThemeToggle({ theme }: { theme: Theme }) {
  const [current, setCurrent] = useOptimistic(theme);
  const label = current === 'dark' ? 'Mode jour' : 'Mode nuit';
  return (
    <button
      type="button"
      aria-label={label}
      className="button button-quiet"
      onClick={() => {
        // `system` peut rester d'une session précédente : seul le navigateur sait ce qu'il affiche.
        const isDark =
          current === 'dark' ||
          (current === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        const next = isDark ? 'light' : 'dark';
        startTransition(async () => {
          setCurrent(next);
          await saveTheme(next);
        });
      }}
    >
      <Icon name={current === 'dark' ? 'sun' : 'moon'} />
      <span className="max-sm:hidden">{label}</span>
    </button>
  );
}
