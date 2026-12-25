'use client';

import { useSyncExternalStore } from 'react';

const WIDE = '(min-width: 1024px)';

function watchWidth(notify: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', notify);
  return () => {
    query.removeEventListener('change', notify);
  };
}

/** Écran assez large pour la liste et le détail côte à côte : le seuil `lg` de Tailwind. */
export function useIsWide(): boolean {
  return useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

const SHORTCUTS_KEY = 'shift:shortcuts';

function watchStorage(notify: () => void) {
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener('storage', notify);
  };
}

/** Un raccourci d'une seule lettre doit pouvoir être coupé (WCAG 2.1.4). */
export function useShortcuts(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(
    watchStorage,
    () => localStorage.getItem(SHORTCUTS_KEY) !== 'off',
    () => true,
  );
  return [
    enabled,
    (next) => {
      localStorage.setItem(SHORTCUTS_KEY, next ? 'on' : 'off');
      // Le navigateur ne prévient que les autres onglets.
      window.dispatchEvent(new StorageEvent('storage', { key: SHORTCUTS_KEY }));
    },
  ];
}

/** Vrai si la frappe s'adresse à la page, et non à un champ, un panneau modal ou le navigateur. */
export function isPageShortcut(event: KeyboardEvent): boolean {
  const { target } = event;
  return !(
    event.defaultPrevented ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (target instanceof Element && target.closest('input, textarea, select, dialog'))
  );
}
