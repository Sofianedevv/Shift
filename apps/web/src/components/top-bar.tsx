import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './ui/icon';
import { LogoMark } from './ui/logo';

/** Barre de la vue : son titre, ou un lien de retour quand la page porte elle-même son `<h1>`. */
export function TopBar({
  title,
  meta,
  back,
  children,
}: {
  title: string;
  meta?: ReactNode;
  back?: '/jobs' | `/jobs?${string}`;
  children?: ReactNode;
}) {
  return (
    <header className="border-line bg-page sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-x-3 border-b pr-4 pl-13 lg:px-6">
      <LogoMark className="lg:hidden" />
      {back ? (
        <Link
          href={back}
          className="text-soft hover:text-ink -ml-1 flex h-14 items-center gap-1 font-medium transition-colors"
        >
          <Icon name="back" />
          {title}
        </Link>
      ) : (
        <h1 className="flex h-14 items-center">{title}</h1>
      )}
      {meta !== undefined && <p className="text-muted text-[13px]">{meta}</p>}
      {children}
    </header>
  );
}
