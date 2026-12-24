import Link from 'next/link';
import { Notice } from '../components/notice';

export default function NotFound() {
  return (
    <Notice title="Page introuvable">
      <p>Cette adresse ne correspond à aucune offre ni à aucune page.</p>
      <Link href="/jobs" className="button mt-4">
        Voir les offres
      </Link>
    </Notice>
  );
}
