import { applicationViewSchema, jobDetailSchema, masterProfileViewSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AnnotatedOffer } from '../../../components/annotated-offer';
import { ApplicationPanel } from '../../../components/application-panel';
import { AutoRefresh } from '../../../components/auto-refresh';
import { Score } from '../../../components/score';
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
          <p className="text-soft mt-3">
            {job.match?.justification ?? 'Offre en cours de lecture.'}
          </p>
          {job.match?.scoreFailure != null && (
            <p className="text-danger mt-1 text-sm">Score refusé : {job.match.scoreFailure}</p>
          )}
        </div>
        <Score match={job.match} />
      </header>
      {job.match === null && <AutoRefresh />}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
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
