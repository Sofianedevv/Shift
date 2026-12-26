'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Navigation à côté de chaque page, sauf de la présentation qu'un visiteur trouve à l'accueil. */
export function Shell({
  visitor,
  nav,
  children,
}: {
  visitor: boolean;
  nav: ReactNode;
  children: ReactNode;
}) {
  const bare = usePathname() === '/' && visitor;
  return (
    <div className={bare ? '' : 'lg:grid lg:grid-cols-[224px_minmax(0,1fr)]'}>
      {!bare && nav}
      <main id="main" className="min-w-0">
        {children}
      </main>
    </div>
  );
}
