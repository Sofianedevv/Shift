/** Emplacement d'un contenu à venir ; `className` lui donne la taille de ce contenu. */
export function Skeleton({ className }: { className: string }) {
  return <span aria-hidden className={`bg-raised block rounded-md ${className}`} />;
}
