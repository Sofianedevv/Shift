import { jobFeedSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { JobRow } from '../../components/job-row';
import { Notice } from '../../components/notice';
import { apiOrNull } from '../../lib/api';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'À postuler' };

export default async function SavedPage() {
  const userId = await requireUserId();
  const [kept, preparing, applied] = await Promise.all(
    ['KEPT', 'PREPARING', 'APPLIED'].map((status) =>
      apiOrNull(`/jobs?status=${status}&userId=${userId}`, jobFeedSchema),
    ),
  );
  if (!kept || !preparing || !applied) redirect('/profile');
  return (
    <>
      <h1>À postuler</h1>
      <p className="text-soft mt-2">
        Les offres que vous avez gardées. Ouvrez-en une pour postuler ou préparer votre dossier.
      </p>
      {kept.items.length > 0 ? (
        <ul className="panel divide-line mt-8 divide-y overflow-hidden">
          {kept.items.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </ul>
      ) : (
        <div className="mt-8">
          <Notice title="Aucune offre gardée">
            <p>Gardez une offre avec le cœur : elle vous attendra ici.</p>
            <Link href="/jobs" className="button mt-4">
              Trier les offres
            </Link>
          </Notice>
        </div>
      )}
      {kept.pageCount > 1 && (
        <Link href="/jobs/list?status=KEPT" className="link mt-4 inline-block text-sm">
          Voir les {kept.total} offres gardées
        </Link>
      )}
      {preparing.items.length > 0 && (
        <section className="mt-12">
          <h2>En préparation</h2>
          <ul className="panel divide-line mt-4 divide-y overflow-hidden">
            {preparing.items.map((job) => (
              <JobRow key={job.id} job={job} />
            ))}
          </ul>
        </section>
      )}
      {applied.items.length > 0 && (
        <section aria-labelledby="applied" className="mt-12">
          <h2 id="applied">Déjà postulé</h2>
          <ul className="panel divide-line mt-4 divide-y overflow-hidden">
            {applied.items.map((job) => (
              <JobRow key={job.id} job={job} />
            ))}
          </ul>
          {applied.pageCount > 1 && (
            <Link href="/jobs/list?status=APPLIED" className="link mt-4 inline-block text-sm">
              Voir les {applied.total} offres
            </Link>
          )}
        </section>
      )}
    </>
  );
}
