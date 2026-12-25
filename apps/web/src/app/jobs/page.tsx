import { ingestionRunViewSchema, type JobFilter, jobFeedSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AutoRefresh } from '../../components/auto-refresh';
import { ImportStatus } from '../../components/import-status';
import { JobFilters } from '../../components/job-filters';
import { JobRow } from '../../components/job-row';
import { Notice } from '../../components/notice';
import { SyncOffers } from '../../components/sync-offers';
import { apiOrNull } from '../../lib/api';
import { parseFilters, toQuery } from '../../lib/filters';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Offres' };

export default async function JobsPage({ searchParams }: PageProps<'/jobs'>) {
  const userId = await requireUserId();
  const params = await searchParams;
  const filter = parseFilters(params);
  const importId = z.uuid().safeParse(params.import).data;
  const query = new URLSearchParams({ ...toQuery(filter), userId });
  const [feed, run] = await Promise.all([
    apiOrNull(`/jobs?${query.toString()}`, jobFeedSchema),
    importId === undefined
      ? null
      : apiOrNull(`/jobs/ingestions/${importId}`, ingestionRunViewSchema),
  ]);
  if (!feed) redirect('/profile');

  const importing = run?.status === 'PENDING' || run?.status === 'RUNNING';
  const { page, ...criteria } = filter;
  const filtered = Object.values(criteria).some((value) => value !== undefined);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="mr-auto">
          <h1>Offres</h1>
          <p className="text-soft mt-2">
            {feed.total} {feed.total > 1 ? 'offres classées' : 'offre classée'} selon votre CV
            maître
            {feed.pendingCount > 0 && `, ${String(feed.pendingCount)} en cours de lecture`}
          </p>
        </div>
        <SyncOffers />
        <Link href="/jobs/import" className="button button-primary">
          Importer une offre
        </Link>
      </div>
      {(importing || feed.pendingCount > 0) && <AutoRefresh />}
      {run && <ImportStatus run={run} />}
      <JobFilters filter={filter} tags={feed.tags} places={feed.places} filtered={filtered} />
      {feed.items.length > 0 ? (
        <>
          <ul className="panel divide-line mt-6 divide-y overflow-hidden">
            {feed.items.map((job) => (
              <JobRow key={job.id} job={job} />
            ))}
          </ul>
          <Pagination filter={filter} page={page} pageCount={feed.pageCount} />
        </>
      ) : (
        <div className="mt-6">
          <EmptyFeed filtered={filtered || page > 1} />
        </div>
      )}
    </>
  );
}

function EmptyFeed({ filtered }: { filtered: boolean }) {
  if (filtered) {
    return (
      <Notice title="Aucune offre ne correspond à ces filtres">
        <p>Baissez le score minimum ou retirez un critère pour élargir la liste.</p>
        <Link href="/jobs" className="button mt-4">
          Effacer les filtres
        </Link>
      </Notice>
    );
  }
  return (
    <Notice title="Aucune offre pour l’instant">
      <p>
        Actualisez les offres pour interroger vos sources, ou collez le texte d’une annonce ou
        l’adresse de sa page. Les offres que vos critères de recherche écartent restent visibles
        avec le filtre de statut « Écartées par vos critères ».
      </p>
      <Link href="/jobs/import" className="button mt-4">
        Importer une offre
      </Link>
    </Notice>
  );
}

function Pagination({
  filter,
  page,
  pageCount,
}: {
  filter: JobFilter;
  page: number;
  pageCount: number;
}) {
  if (pageCount === 1) return null;
  const to = (target: number) => ({
    pathname: '/jobs',
    query: toQuery({ ...filter, page: target }),
  });
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
      {page > 1 && (
        <Link className="button" href={to(page - 1)}>
          Page précédente
        </Link>
      )}
      <span className="text-soft tabular-nums">
        Page {page} sur {pageCount}
      </span>
      {page < pageCount && (
        <Link className="button" href={to(page + 1)}>
          Page suivante
        </Link>
      )}
    </nav>
  );
}
