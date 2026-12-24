'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/jobs', label: 'Offres' },
  { href: '/queue', label: 'Prêt à envoyer' },
  { href: '/profile', label: 'CV maître' },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principale" className="flex gap-1 text-sm">
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname.startsWith(href) ? 'page' : undefined}
          className="text-soft hover:text-ink aria-[current=page]:bg-raised aria-[current=page]:text-ink flex h-9 items-center rounded-lg px-2 whitespace-nowrap transition-colors duration-150 sm:px-3"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
