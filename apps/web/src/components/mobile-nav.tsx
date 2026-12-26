'use client';

import { type ReactNode, useState } from 'react';
import { Icon } from './ui/icon';
import { Sheet } from './ui/sheet';

/** Le bouton se pose dans la marge que `TopBar` lui réserve sur petit écran. */
export function MobileNav({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Ouvrir la navigation"
        className="button button-quiet fixed top-2.5 left-2 z-20 w-9 px-0"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="menu" />
      </button>
      <Sheet
        open={open}
        side="left"
        label="Navigation"
        onClose={() => {
          setOpen(false);
        }}
      >
        <div
          className="h-full"
          onClick={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest('a, [aria-haspopup="dialog"]')
            )
              setOpen(false);
          }}
        >
          {children}
        </div>
      </Sheet>
    </div>
  );
}
