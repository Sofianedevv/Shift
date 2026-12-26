import { useEffect } from 'react';

/** Demande confirmation avant de quitter la page tant que `dirty` est vrai. */
// shortcut: le bouton Retour du navigateur n'est pas retenu, quand Next saura bloquer une navigation.
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const hold = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      const stays =
        !link ||
        link.target === '_blank' ||
        link.pathname === window.location.pathname ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey;
      if (stays || window.confirm('Quitter sans enregistrer vos modifications ?')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('click', hold, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('click', hold, true);
    };
  }, [dirty]);
}
