import { applicationViewSchema, jobDetailSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AnnotatedOffer } from '../../../components/annotated-offer';
import { ApplicationPanel } from '../../../components/application-panel';
import { AutoRefresh } from '../../../components/auto-refresh';
import { MatchBreakdown } from '../../../components/match-breakdown';
import { ApplyLink, OfferTitle } from '../../../components/offer-panel';
import { TopBar } from '../../../components/top-bar';
import { TriageActions } from '../../../components/triage-buttons';
import { api, apiOrNull } from '../../../lib/api';
import { canTriage, feedStatusOf } from '../../../lib/filters';
import { requireUserId } from '../../../lib/session';

export const metadata: Metadata = { title: 'Offre' };

/** Dossier de candidature, relu face au texte de l'offre. */
export default async function JobPage({ params, searchParams }: PageProps<'/jobs/[id]'>) {
  const userId = await requireUserId();
  const id = z.uuid().safeParse((await params).id).data;
  if (id === undefined) notFound();
  const job = await apiOrNull(`/jobs/${id}?userId=${userId}`, jobDetailSchema);
  if (!job) notFound();
  const [application, { resume }] = await Promise.all([
    job.applicationId === null
      ? null
      : api(`/applications/${job.applicationId}`, applicationViewSchema),
    api(`/profiles/${userId}`, masterProfileViewSchema),
  ]);
  const { document } = await searchParams;
  const { match } = job;
  // Sans jugement encore : rien ne l'écarte.
  const progress = { ...job, match: match ?? { discarded: false } };

  return (
    <>
      <TopBar title="Offres" back={`/jobs?status=${feedStatusOf(progress)}&offer=${job.id}`} />
      <div className="mx-auto max-w-[1280px] px-4 py-6 lg:px-6">
        <OfferTitle as="h1" job={job} />
        <div className="mt-4 flex flex-wrap gap-2">
          {canTriage(progress) && <TriageActions jobId={job.id} triage={job.triage} />}
          <ApplyLink job={job} />
        </div>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <ApplicationPanel
            job={job}
            application={application}
            resumeName={resume?.fileName ?? null}
            showLetter={document === 'letter'}
          />
          <section aria-labelledby="offer" className="panel p-5 lg:p-6">
            <h2 id="offer">L’offre</h2>
            <div className="border-line mt-4 border-b pb-6">
              {match ? (
                <MatchBreakdown match={match} />
              ) : (
                <p role="status" className="text-soft">
                  <AutoRefresh />
                  Comparaison avec votre profil en cours
                </p>
              )}
            </div>
            <div className="mt-6">
              <AnnotatedOffer paragraphs={job.paragraphs} />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
