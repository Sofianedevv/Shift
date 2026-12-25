import { applicationQueueSchema } from '@shift/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { QueueCard } from '../../components/queue-card';
import { SentButton } from '../../components/sent-button';
import { TopBar } from '../../components/top-bar';
import { Notice } from '../../components/ui/notice';
import { api } from '../../lib/api';
import { requireUserId } from '../../lib/session';

export const metadata: Metadata = { title: 'File d’envoi' };

export default async function QueuePage() {
  const userId = await requireUserId();
  const queue = await api(`/applications?userId=${userId}`, applicationQueueSchema);
  const ready = queue.filter(({ status }) => status === 'READY_TO_SEND');
  const sent = queue.filter(({ status }) => status === 'SENT');
  return (
    <>
      <TopBar
        title="File d’envoi"
        meta={
          <>
            <span className="num">{ready.length}</span>
            <span className="sr-only"> à envoyer</span>
          </>
        }
      />
      <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
        {ready.length > 0 ? (
          <>
            <p className="text-soft">
              Shift n’envoie rien à votre place : postulez chez l’employeur, puis notez-le ici.
            </p>
            <div className="mt-4 grid gap-4">
              {ready.map((application) => (
                <QueueCard key={application.id} application={application} />
              ))}
            </div>
          </>
        ) : (
          <Notice title="Aucun dossier à envoyer">
            <p>Préparez un dossier depuis une offre, relisez-le, puis validez-le.</p>
            <Link href="/jobs?status=TO_PREPARE" className="button">
              Voir les offres à préparer
            </Link>
          </Notice>
        )}
        {sent.length > 0 && (
          <section aria-labelledby="sent" className="mt-10">
            <h2 id="sent">Envoyées</h2>
            <ul className="border-line divide-line mt-3 divide-y border-y">
              {sent.map((application) => (
                <li key={application.id} className="flex items-center gap-4 py-2">
                  <p className="min-w-0 flex-1 wrap-anywhere">
                    <Link href={`/jobs/${application.offer.id}`} className="link">
                      {application.offer.title}
                    </Link>
                    <span className="text-muted block text-[13px]">
                      {application.offer.company ?? 'Entreprise non précisée'}
                    </span>
                  </p>
                  <SentButton application={application} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
