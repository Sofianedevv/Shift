import type { ReactNode } from 'react';

/** État vide ou d'erreur qui occupe la place du contenu. */
export function Notice({
  title,
  role,
  children,
}: {
  title: string;
  role?: 'alert';
  children: ReactNode;
}) {
  return (
    <section role={role} className="panel px-6 py-12 sm:px-10">
      <h2>{title}</h2>
      <div className="text-soft mt-2 max-w-[60ch]">{children}</div>
    </section>
  );
}
