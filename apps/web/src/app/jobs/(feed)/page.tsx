import {
  type FeedStatus,
  ingestionRunViewSchema,
  jobFeedSchema,
  type JobFilter,
  masterProfileViewSchema,
} from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AutoRefresh } from '../../../components/auto-refresh';
import { ImportStatus } from '../../../components/import-status';
import { JobSearch } from '../../../components/job-search';
import { OfferBoard } from '../../../components/offer-board';
import { Pagination } from '../../../components/pagination';
import { TopBar } from '../../../components/top-bar';
import { TriageBar } from '../../../components/triage-bar';
import { Icon } from '../../../components/ui/icon';
import { Notice } from '../../../components/ui/notice';
import { api, apiOrNull } from '../../../lib/api';
import { stageOf } from '../../../lib/application';
import { type Gate, jobsHref, parseFilters, toQuery } from '../../../lib/filters';
import { isSignedIn } from '../../../lib/session';

export const metadata: Metadata = { title: 'Offres' };

export default async function JobsPage({ searchParams }: PageProps<'/jobs'>) {
  const signedIn = await isSignedIn();
  const params = await searchParams;
  const asked = parseFilters(params);
  const importId = z.uuid().safeParse(params.import).data;
  const query = new URLSearchParams(toQuery(asked));
  const [feed, profile, run] = await Promise.all([
    api(`/jobs?${query.toString()}`, jobFeedSchema),
    signedIn ? apiOrNull('/profile', masterProfileViewSchema) : null,
    importId === undefined || !signedIn
      ? null
      : apiOrNull(`/jobs/ingestions/${importId}`, ingestionRunViewSchema),
  ]);
  const gate: Gate = !signedIn ? 'login' : profile ? null : 'profile';
  // Sans profil, les offres n'ont ni étape ni score : l'API ignore ces deux critères.
  const filter: JobFilter = gate ? { ...asked, status: 'NEW', minScore: undefined } : asked;

  const { status, page, ...criteria } = filter;
  // Les dossiers prêts n'ont qu'une page : celle où on les envoie.
  if (status === 'READY') redirect('/queue');
  const active = Object.values(criteria).filter((value) => value !== undefined).length;
  const unfiltered = jobsHref({ status, page: 1 });
  const importing = run?.status === 'PENDING' || run?.status === 'RUNNING';
  const preparing = feed.items.some(
    ({ revision }) => revision !== null && stageOf(revision).kind === 'working',
  );
  return (
    <div className="flex flex-col lg:h-dvh">
      <TopBar
        title="Offres"
        meta={
          <>
            <span className="num">{feed.total}</span>
            <span className="sr-only"> dans cette liste</span>
            {feed.pendingCount > 0 && `, ${String(feed.pendingCount)} en cours de lecture`}
          </>
        }
      >
        {active > 0 && (
          <Link href={unfiltered} className="link text-soft ml-auto text-[13px] lg:ml-1">
            {active > 1 ? `${String(active)} filtres actifs` : '1 filtre actif'}, effacer
          </Link>
        )}
        <JobSearch filter={filter} />
        <Link
          href="/jobs/import"
          aria-label="Importer une offre"
          className={`button px-2.5 sm:px-3 ${active > 0 ? '' : 'ml-auto'} lg:ml-0`}
        >
          <Icon name="plus" />
          <span className="hidden sm:inline">Importer une offre</span>
        </Link>
      </TopBar>
      <TriageBar filter={filter} feed={feed} personal={gate === null} />
      {(importing || preparing || feed.pendingCount > 0) && <AutoRefresh />}
      {run && <ImportStatus run={run} />}
      <OfferBoard
        key={jobsHref(filter)}
        items={feed.items}
        status={status}
        hasResume={profile !== null && profile.resume !== null}
        gate={gate}
        empty={
          active > 0 || page > 1 ? (
            <Notice title="Aucune offre ne correspond à ces filtres">
              <p>Retirez un critère, ou cherchez dans une autre étape.</p>
              <Link href={unfiltered} className="button">
                Réinitialiser les filtres
              </Link>
            </Notice>
          ) : (
            <EmptyStage status={status} pending={feed.pendingCount > 0} />
          )
        }
      >
        <Pagination filter={filter} pageCount={feed.pageCount} />
      </OfferBoard>
    </div>
  );
}

type Stage = Exclude<FeedStatus, 'READY'>;

const EMPTY: Record<Stage, { title: string; text: string }> = {
  NEW: {
    title: 'Plus d’offre à trier',
    text: 'Actualisez les sources depuis la barre latérale, ou importez une annonce trouvée ailleurs.',
  },
  TO_PREPARE: {
    title: 'Aucune offre à préparer',
    text: 'Mettez une offre recommandée en favori : elle vous attendra ici, avec les dossiers à relire.',
  },
  SENT: {
    title: 'Aucune candidature envoyée',
    text: 'Vos candidatures arrivent ici quand vous les marquez comme envoyées.',
  },
  DISCARDED: {
    title: 'Aucune offre écartée',
    text: 'Les offres que vos critères écartent restent consultables ici.',
  },
};

function EmptyStage({ status, pending }: { status: Stage; pending: boolean }) {
  if (status === 'NEW' && pending) {
    return (
      <Notice title="Vos offres arrivent">
        <p>Shift les compare à votre profil. Elles s’affichent ici au fur et à mesure.</p>
      </Notice>
    );
  }
  const { title, text } = EMPTY[status];
  return (
    <Notice title={title}>
      <p>{text}</p>
      {status === 'NEW' ? (
        <Link href="/jobs/import" className="button">
          Importer une offre
        </Link>
      ) : (
        <Link href="/jobs" className="button">
          Voir les offres recommandées
        </Link>
      )}
    </Notice>
  );
}
