import { applicationViewSchema, jobDetailSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AnnotatedOffer } from '../../../components/annotated-offer';
import { ApplicationPanel } from '../../../components/application-panel';
import { AutoRefresh } from '../../../components/auto-refresh';
import { MatchBreakdown } from '../../../components/match-breakdown';
import { ApplyLink, GatedActions, OfferTitle } from '../../../components/offer-panel';
import { TopBar } from '../../../components/top-bar';
import { TriageActions } from '../../../components/triage-buttons';
import { api, apiOrNull } from '../../../lib/api';
import { canTriage, feedStatusOf } from '../../../lib/filters';
import { isSignedIn } from '../../../lib/session';

export const metadata: Metadata = { title: 'Offre' };

/** Dossier de candidature, relu face au texte de l'offre. */
export default async function JobPage({ params, searchParams }: PageProps<'/jobs/[id]'>) {
  const id = z.uuid().safeParse((await params).id).data;
  if (id === undefined) notFound();
  const job = await apiOrNull(`/jobs/${id}`, jobDetailSchema);
  if (!job) notFound();
  const signedIn = await isSignedIn();
  const [application, profile] = await Promise.all([
    job.applicationId === null
      ? null
      : api(`/applications/${job.applicationId}`, applicationViewSchema),
    signedIn ? apiOrNull('/profile', masterProfileViewSchema) : null,
  ]);
  const { document } = await searchParams;
  const { match } = job;
  const gate = !signedIn ? 'login' : profile ? null : 'profile';

  return (
    <>
      <TopBar title="Offres" back={`/jobs?status=${feedStatusOf(job)}&offer=${job.id}`} />
      <div className="mx-auto max-w-[1280px] px-4 py-6 lg:px-6">
        <OfferTitle as="h1" job={job} />
        <div className="mt-4 flex flex-wrap gap-2">
          {!gate && canTriage(job) && <TriageActions jobId={job.id} triage={job.triage} />}
          <ApplyLink job={job} />
        </div>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {gate ? (
            <section aria-labelledby="application" className="panel p-5 lg:p-6">
              <h2 id="application">Votre dossier</h2>
              <div className="mt-4">
                <GatedActions gate={gate} jobId={job.id} />
              </div>
            </section>
          ) : (
            <ApplicationPanel
              job={job}
              application={application}
              resumeName={profile?.resume?.fileName ?? null}
              showLetter={document === 'letter'}
            />
          )}
          <section aria-labelledby="offer" className="panel p-5 lg:p-6">
            <h2 id="offer">L’offre</h2>
            {!gate && (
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
            )}
            <div className="mt-6">
              <AnnotatedOffer paragraphs={job.paragraphs} />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
