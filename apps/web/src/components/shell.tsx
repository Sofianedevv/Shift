'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Pages d'un visiteur qui montrent la présentation. */
const LANDING = ['/', '/login', '/register'];

/** Navigation à côté de chaque page, sauf de la présentation montrée aux visiteurs. */
export function Shell({
  visitor,
  nav,
  children,
}: {
  visitor: boolean;
  nav: ReactNode;
  children: ReactNode;
}) {
  const bare = LANDING.includes(usePathname()) && visitor;
  return (
    <div className={bare ? '' : 'lg:grid lg:grid-cols-[224px_minmax(0,1fr)]'}>
      {!bare && nav}
      <main id="main" className={`min-w-0 ${bare ? '' : 'page'}`}>
        {children}
      </main>
    </div>
  );
}
