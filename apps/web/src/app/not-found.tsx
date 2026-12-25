import Link from 'next/link';
import { Notice } from '../components/ui/notice';

export default function NotFound() {
  return (
    <Notice as="h1" title="Page introuvable">
      <p>Cette adresse ne correspond à aucune offre ni à aucune page.</p>
      <Link href="/jobs" className="button">
        Voir les offres
      </Link>
    </Notice>
  );
}
