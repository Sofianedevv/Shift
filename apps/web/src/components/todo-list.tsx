import type { JobOverview } from '@shift/shared';
import Link from 'next/link';
import { Icon } from './ui/icon';

const plural = (count: number, one: string, many: string) => (count > 1 ? many : one);

/** Du plus proche de l'envoi au plus éloigné ; rien si rien n'attend. */
export function TodoList({ overview }: { overview: JobOverview }) {
  const { readyApplications, openDrafts, latestDraftOfferId, keptOffers } = overview;
  const steps = [
    {
      count: readyApplications,
      label: plural(readyApplications, 'dossier prêt à envoyer', 'dossiers prêts à envoyer'),
      action: 'Ouvrir la file',
      href: '/queue',
    },
    {
      count: openDrafts,
      label: plural(openDrafts, 'dossier à terminer', 'dossiers à terminer'),
      action: plural(openDrafts, 'Reprendre', 'Reprendre le dernier'),
      href: `/jobs/${latestDraftOfferId ?? ''}`,
    },
    {
      count: keptOffers,
      label: plural(
        keptOffers,
        'offre de votre liste sans dossier',
        'offres de votre liste sans dossier',
      ),
      action: 'Choisir une offre',
      href: '/jobs?status=TO_PREPARE',
    },
  ] as const;
  const waiting = steps.filter(({ count }) => count > 0);
  if (waiting.length === 0) return null;
  return (
    <section>
      <h2 id="todo">À faire maintenant</h2>
      <ul aria-labelledby="todo" className="panel divide-line mt-3 divide-y overflow-hidden">
        {waiting.map(({ count, label, action, href }) => (
          <li key={label}>
            <Link
              href={href}
              className="hover:bg-accent-wash flex items-center gap-3 px-5 py-3 -outline-offset-2 transition-colors lg:px-6"
            >
              <span className="min-w-0 flex-1 font-medium">
                <span className="num">{count}</span> {label}
              </span>
              <span className="text-accent flex items-center gap-1 text-[13px] font-medium">
                {action}
                <Icon name="chevron" className="-rotate-90" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
