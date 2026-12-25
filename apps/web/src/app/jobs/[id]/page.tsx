import {
  applicationViewSchema,
  type JobDetail,
  jobDetailSchema,
  masterProfileViewSchema,
} from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AnnotatedOffer } from '../../../components/annotated-offer';
import { ApplicationPanel } from '../../../components/application-panel';
import { AutoRefresh } from '../../../components/auto-refresh';
import { Score } from '../../../components/score';
import { ScoreBreakdown } from '../../../components/score-breakdown';
import { TriageActions } from '../../../components/triage-actions';
import { api, apiOrNull } from '../../../lib/api';
import { offerFacts } from '../../../lib/labels';
import { requireUserId } from '../../../lib/session';

export const metadata: Metadata = { title: 'Offre' };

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

  return (
    <>
      <Link href="/jobs" className="link text-sm">
        Offres
      </Link>
      <header className="mt-4 flex flex-wrap items-start justify-between gap-x-12 gap-y-4">
        <div className="max-w-[60ch]">
          <h1>{job.title}</h1>
          <p className="mt-2">
            {job.company ?? 'Entreprise non précisée'}
            <span className="text-muted"> {offerFacts(job)}</span>
          </p>
          {job.match?.discarded && (
            <p className="text-missing mt-3 text-sm">{job.match.justification}</p>
          )}
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <ApplyLink job={job} />
            {job.match && job.status === 'NEW' && (!job.match.discarded || job.triage !== null) && (
              <TriageActions jobId={job.id} title={job.title} triage={job.triage} />
            )}
          </div>
        </div>
        <Score match={job.match} />
      </header>
      {job.match === null && <AutoRefresh />}
      {job.match && (
        <section aria-labelledby="score" className="panel mt-8 p-6">
          <h2 id="score">Détail du score</h2>
          <div className="mt-4">
            <ScoreBreakdown breakdown={job.match.breakdown} />
          </div>
        </section>
      )}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <AnnotatedOffer job={job} />
        <ApplicationPanel
          job={job}
          application={application}
          resumeName={resume?.fileName ?? null}
          showLetter={document === 'letter'}
        />
      </div>
    </>
  );
}

/** Shift n'envoie rien : l'utilisateur postule chez l'employeur (ADR-003). */
function ApplyLink({ job }: { job: JobDetail }) {
  if (job.applyUrl !== null) {
    return (
      <a
        href={job.applyUrl}
        target="_blank"
        rel="noreferrer"
        className="button button-primary"
        title="Ouvre l’annonce d’origine"
      >
        Postuler
      </a>
    );
  }
  if (job.applyEmail !== null) {
    return (
      <a href={`mailto:${encodeURIComponent(job.applyEmail)}`} className="button button-primary">
        Postuler par e-mail
      </a>
    );
  }
  return null;
}
