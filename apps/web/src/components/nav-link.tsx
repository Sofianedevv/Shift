'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './ui/icon';

export function NavLink({
  href,
  icon,
  label,
  children,
}: {
  href: '/' | '/jobs' | '/queue' | '/profile';
  icon: IconName;
  label: string;
  /** Compteur éventuel. */
  children?: ReactNode;
}) {
  const path = usePathname();
  const current = href === '/' ? path === href : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className="text-soft hover:text-ink aria-[current=page]:bg-accent-wash aria-[current=page]:text-accent flex h-8 items-center gap-2.5 rounded-lg pr-1.5 pl-2 font-medium transition-colors"
    >
      <Icon name={icon} />
      {label}
      {children}
    </Link>
  );
}
