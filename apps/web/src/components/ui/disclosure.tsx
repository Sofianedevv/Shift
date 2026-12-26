import type { ReactNode } from 'react';
import { Icon } from './icon';

/** Contenu secondaire, replié derrière son libellé. */
export function Disclosure({
  label,
  open,
  className = '',
  children,
}: {
  label: string;
  /** Force l'ouverture ; sinon le choix reste à l'utilisateur. */
  open?: true | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details open={open} className={`disclosure group ${className}`}>
      <summary className="text-soft hover:text-ink flex cursor-pointer list-none gap-2 py-1.5 transition-colors [&::-webkit-details-marker]:hidden">
        <Icon name="chevron" className="mt-0.5 transition-transform group-open:rotate-180" />
        {label}
      </summary>
      {children}
    </details>
  );
}
