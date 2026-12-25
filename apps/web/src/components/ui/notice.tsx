import type { ReactNode } from 'react';

/** État vide ou d'erreur qui occupe la place du contenu. */
export function Notice({
  title,
  as: Heading = 'h2',
  role,
  children,
}: {
  title: string;
  /** `h1` quand l'état remplace toute la page. */
  as?: 'h1' | 'h2';
  role?: 'alert';
  children: ReactNode;
}) {
  return (
    <section role={role} className="mx-auto grid max-w-md justify-items-start gap-2 px-6 py-20">
      <Heading>{title}</Heading>
      <div className="text-soft grid justify-items-start gap-5">{children}</div>
    </section>
  );
}
