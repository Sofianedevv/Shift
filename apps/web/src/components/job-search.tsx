'use client';

import type { JobFilter } from '@shift/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useTransition } from 'react';
import { isPageShortcut, useShortcuts } from '../lib/browser';
import { jobsHref } from '../lib/filters';
import { Icon } from './ui/icon';
import { Kbd } from './ui/kbd';

const TYPING_PAUSE_MS = 250;

/** Filtre l'onglet courant pendant la frappe. */
export function JobSearch({ filter }: { filter: JobFilter }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, startTransition] = useTransition();
  const [shortcuts] = useShortcuts();

  const search = () => {
    clearTimeout(timer.current);
    const q = input.current?.value.trim();
    startTransition(() => {
      router.replace(jobsHref({ ...filter, q: q === '' ? undefined : q, page: 1 }));
    });
  };

  // Des filtres effacés ailleurs vident le champ, sans gêner une frappe en cours.
  useEffect(() => {
    const field = input.current;
    if (field && field !== document.activeElement) field.value = filter.q ?? '';
  }, [filter.q]);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const command = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
    if (!command && !(shortcuts && event.key === '/' && isPageShortcut(event))) return;
    event.preventDefault();
    input.current?.select();
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <form
      role="search"
      className="relative order-last mb-3 -ml-9 grow basis-full lg:order-none lg:mb-0 lg:ml-auto lg:grow-0 lg:basis-80"
      onSubmit={(event) => {
        event.preventDefault();
        search();
        // Le clavier revient à la liste : les raccourcis agissent aussitôt sur les résultats.
        input.current?.blur();
      }}
    >
      <Icon
        name="search"
        className={`pointer-events-none absolute top-2.5 left-3 transition-colors ${pending ? 'text-ink' : 'text-muted'}`}
      />
      <input
        ref={input}
        type="search"
        name="q"
        aria-label="Rechercher un poste ou une entreprise"
        aria-keyshortcuts="/ Control+K Meta+K"
        placeholder="Poste ou entreprise"
        maxLength={100}
        defaultValue={filter.q}
        className="control peer h-9 py-0 pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden"
        onChange={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(search, TYPING_PAUSE_MS);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
      <span className="pointer-events-none absolute top-2 right-2 hidden peer-focus:hidden lg:block">
        <Kbd>/</Kbd>
      </span>
    </form>
  );
}
