import { jobOverviewSchema, sentApplicationsSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TopBar } from '../../components/top-bar';
import { Notice } from '../../components/ui/notice';
import { api, apiOrNull } from '../../lib/api';
import { formatDay, sentThisWeek } from '../../lib/labels';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Accueil' };

const RECENT = 10;

export default async function HomePage() {
  const userId = await requireUserId();
  const [overview, sent] = await Promise.all([
    apiOrNull(`/jobs/overview?userId=${userId}`, jobOverviewSchema),
    api(`/applications/sent?userId=${userId}`, sentApplicationsSchema),
  ]);
  if (!overview) redirect('/profile');

  const figures = [
    { label: 'Candidatures envoyées', value: sent.length },
    { label: 'Ces 7 derniers jours', value: sentThisWeek(sent) },
    { label: 'Prêtes à envoyer', value: overview.readyApplications },
  ];
  return (
    <>
      <TopBar title="Accueil" />
      <div className="max-w-5xl px-4 py-6 lg:px-6">
        <dl className="panel divide-line grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {figures.map(({ label, value }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-4 px-5 py-3 sm:block sm:py-5 lg:px-6"
            >
              <dt className="text-soft">{label}</dt>
              <dd className="num text-2xl leading-8 font-medium sm:mt-1">{value}</dd>
            </div>
          ))}
        </dl>
        {sent.length > 0 ? (
          <section aria-labelledby="recent" className="mt-8">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="recent">Candidatures récentes</h2>
              <Link href="/jobs?status=SENT" className="link text-soft">
                Tout voir
              </Link>
            </div>
            <ul aria-labelledby="recent" className="border-line divide-line mt-3 divide-y border-y">
              {sent.slice(0, RECENT).map(({ offerId, title, company, sentAt }) => (
                <li
                  key={offerId}
                  className="flex flex-col gap-x-4 py-2.5 sm:flex-row sm:items-center"
                >
                  <p className="min-w-0 flex-1 wrap-anywhere">
                    <Link href={`/jobs/${offerId}`} className="link">
                      {title}
                    </Link>
                    <span className="text-muted block text-[13px]">
                      {company ?? 'Entreprise non précisée'}
                    </span>
                  </p>
                  <time dateTime={sentAt} className="num text-muted text-[13px]">
                    {formatDay(sentAt)}
                  </time>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Notice title="Aucune candidature envoyée">
            <p>Elles apparaîtront ici dès que vous en noterez une comme envoyée.</p>
            <Link href="/jobs" className="button button-primary">
              Voir les offres
            </Link>
          </Notice>
        )}
      </div>
    </>
  );
}
