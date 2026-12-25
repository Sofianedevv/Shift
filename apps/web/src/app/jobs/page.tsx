import { ingestionRunViewSchema, jobFeedSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AutoRefresh } from '../../components/auto-refresh';
import { ImportStatus } from '../../components/import-status';
import { JobDeck } from '../../components/job-deck';
import { Notice } from '../../components/notice';
import { SyncOffers } from '../../components/sync-offers';
import { apiOrNull } from '../../lib/api';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Offres' };

export default async function DeckPage({ searchParams }: PageProps<'/jobs'>) {
  const userId = await requireUserId();
  const importId = z.uuid().safeParse((await searchParams).import).data;
  const [feed, run] = await Promise.all([
    apiOrNull(`/jobs?status=NEW&userId=${userId}`, jobFeedSchema),
    importId === undefined
      ? null
      : apiOrNull(`/jobs/ingestions/${importId}`, ingestionRunViewSchema),
  ]);
  if (!feed) redirect('/profile');

  const importing = run?.status === 'PENDING' || run?.status === 'RUNNING';
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto">Offres</h1>
        <Link href="/jobs/list" className="button">
          Liste et filtres
        </Link>
        <SyncOffers />
        <Link href="/jobs/import" className="button">
          Importer une offre
        </Link>
      </div>
      {(importing || feed.pendingCount > 0) && <AutoRefresh />}
      {run && <ImportStatus run={run} />}
      <JobDeck
        jobs={feed.items}
        total={feed.total}
        empty={
          <Notice title="Plus d’offre à trier">
            <p>
              Actualisez les offres pour interroger vos sources, ou retrouvez celles que vous avez
              gardées.
            </p>
            <Link href="/saved" className="button mt-4">
              Voir les offres gardées
            </Link>
          </Notice>
        }
      />
    </>
  );
}
