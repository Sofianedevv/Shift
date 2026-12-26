'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { Icon } from './icon';

const SIDES = {
  left: 'mr-auto h-dvh max-h-dvh w-72 -translate-x-full starting:open:-translate-x-full',
  right: 'ml-auto h-dvh max-h-dvh w-full max-w-sm translate-x-full starting:open:translate-x-full',
  center:
    'mx-auto my-auto h-[85dvh] w-[min(48rem,100%)] translate-y-[100dvh] rounded-2xl starting:open:translate-y-[100dvh]',
  compact:
    'mx-auto my-auto max-h-[85dvh] w-[min(28rem,calc(100%-2rem))] translate-y-[100dvh] rounded-2xl starting:open:translate-y-[100dvh]',
  bottom:
    'mt-auto h-[92dvh] w-full max-w-none translate-y-full rounded-t-2xl starting:open:translate-y-full',
};

/** Panneau modal, posé contre un bord ou centré. `<dialog>` gère le focus, Échap et l'inertie de la page. */
export function Sheet({
  open,
  onClose,
  label,
  side,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  side: keyof typeof SIDES;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      // `close` part aussi quand `open` vient de passer à faux : ne pas fermer deux fois.
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className={`bg-card text-ink open:flex m-0 max-w-full flex-col overscroll-contain transition-[translate,overlay,display] transition-discrete duration-200 open:translate-0 backdrop:bg-black/40 ${SIDES[side]}`}
    >
      <div className="border-line flex h-14 shrink-0 items-center justify-between gap-4 border-b pr-2 pl-5">
        <p className="truncate font-semibold">{label}</p>
        <button
          type="button"
          aria-label="Fermer"
          className="button button-quiet w-9 px-0"
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
      </div>
      {/* Zone défilante : elle doit s'atteindre au clavier. */}
      <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto -outline-offset-2">
        {children}
      </div>
      {footer && <div className="border-line shrink-0 border-t p-4">{footer}</div>}
    </dialog>
  );
}
