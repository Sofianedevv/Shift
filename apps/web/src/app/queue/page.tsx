import { applicationQueueSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice } from '../../components/notice';
import { QueueCard } from '../../components/queue-card';
import { api } from '../../lib/api';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'Prêt à envoyer' };

export default async function QueuePage() {
  const userId = await requireUserId();
  const queue = await api(`/applications?userId=${userId}`, applicationQueueSchema);
  const ready = queue.filter(({ status }) => status === 'READY_TO_SEND');
  const sent = queue.filter(({ status }) => status === 'SENT');
  return (
    <>
      <h1>Prêt à envoyer</h1>
      <p className="text-soft mt-2">
        Les dossiers que vous avez validés. Shift n’envoie rien : vous postulez, puis vous le notez
        ici.
      </p>
      <div className="mt-8 grid gap-6">
        {ready.length > 0 ? (
          ready.map((application) => <QueueCard key={application.id} application={application} />)
        ) : (
          <Notice title="Aucun dossier à envoyer">
            <p>Préparez un dossier depuis une offre, relisez-le, puis validez-le.</p>
            <Link href="/jobs" className="button mt-4">
              Voir les offres
            </Link>
          </Notice>
        )}
      </div>
      {sent.length > 0 && (
        <section className="mt-12">
          <h2>Envoyées</h2>
          <ul className="panel divide-line mt-4 divide-y">
            {sent.map(({ id, offer }) => (
              <li key={id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-6 py-3">
                <Link href={`/jobs/${offer.id}`} className="link">
                  {offer.title}
                </Link>
                <span className="text-soft">{offer.company ?? 'Entreprise non précisée'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
