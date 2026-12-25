import { jobFeedSchema, jobOverviewSchema, sentApplicationsSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TodoList } from '../../components/todo-list';
import { TopBar } from '../../components/top-bar';
import { Badge } from '../../components/ui/badge';
import { api, apiOrNull } from '../../lib/api';
import { formatDay, MATCH_TONES, sentThisWeek } from '../../lib/labels';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Accueil' };

const SHOWN = 5;
const LIST = 'border-line divide-line mt-3 divide-y border-y';

export default async function HomePage() {
  const userId = await requireUserId();
  const [overview, feed, sent] = await Promise.all([
    apiOrNull(`/jobs/overview?userId=${userId}`, jobOverviewSchema),
    apiOrNull(`/jobs?userId=${userId}`, jobFeedSchema),
    api(`/applications/sent?userId=${userId}`, sentApplicationsSchema),
  ]);
  if (!overview || !feed) redirect('/profile');

  const figures = [
    { label: 'Candidatures envoyées', value: sent.length },
    { label: 'Ces 7 derniers jours', value: sentThisWeek(sent) },
  ];
  return (
    <>
      <TopBar title="Accueil" />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6 lg:px-6">
        <dl className="panel divide-line grid grid-cols-2 divide-x">
          {figures.map(({ label, value }) => (
            <div key={label} className="px-5 py-4 lg:px-6">
              <dt className="text-soft">{label}</dt>
              <dd className="num mt-1 text-2xl leading-8 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <TodoList overview={overview} />
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <section>
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="best">Meilleures offres à trier</h2>
              {feed.total > 0 && (
                <Link href="/jobs" className="link text-soft">
                  Tout trier
                </Link>
              )}
            </div>
            {feed.items.length > 0 ? (
              <ul aria-labelledby="best" className={LIST}>
                {feed.items.slice(0, SHOWN).map(({ id, title, company, match }) => (
                  <li key={id} className="flex items-center gap-4 py-2.5">
                    <p className="min-w-0 flex-1 wrap-anywhere">
                      <Link href={`/jobs?offer=${id}`} className="link">
                        {title}
                      </Link>
                      <span className="text-muted block text-[13px]">
                        {company ?? 'Entreprise non précisée'}
                      </span>
                    </p>
                    <Badge tone={MATCH_TONES[match.label]}>
                      <span className="num">{match.totalScore} %</span>
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-soft mt-3">
                {feed.pendingCount > 0
                  ? 'Vos offres sont en cours de lecture.'
                  : 'Aucune offre à trier. Les prochaines collectes en apporteront.'}
              </p>
            )}
          </section>
          <section>
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="recent">Candidatures récentes</h2>
              {sent.length > 0 && (
                <Link href="/jobs?status=SENT" className="link text-soft">
                  Tout voir
                </Link>
              )}
            </div>
            {sent.length > 0 ? (
              <ul aria-labelledby="recent" className={LIST}>
                {sent.slice(0, SHOWN).map(({ offerId, title, company, sentAt }) => (
                  <li key={offerId} className="py-2.5 wrap-anywhere">
                    <Link href={`/jobs/${offerId}`} className="link">
                      {title}
                    </Link>
                    <p className="text-muted text-[13px]">
                      {company ?? 'Entreprise non précisée'} ·{' '}
                      <time dateTime={sentAt} className="num">
                        {formatDay(sentAt)}
                      </time>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-soft mt-3">
                Aucune candidature envoyée. Elles apparaîtront ici dès que vous en noterez une.
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
