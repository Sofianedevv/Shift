import type { QueuedApplication } from '@shift/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { changeStatus } from '../lib/actions';
import { letterText } from '../lib/application';
import { ActionForm } from './action-form';
import { CopyButton } from './copy-button';

export function QueueCard({ application }: { application: QueuedApplication }) {
  const { id, revisionId, offer, pdf, email, answers, coverLetter } = application;
  return (
    <article className="panel p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2>
            <Link href={`/jobs/${offer.id}`}>{offer.title}</Link>
          </h2>
          <p className="text-soft">{offer.company ?? 'Entreprise non précisée'}</p>
        </div>
        <ActionForm
          action={changeStatus.bind(null, id, revisionId, 'SENT')}
          submitLabel="Marquer comme envoyée"
          pendingLabel="Enregistrement…"
          confirmation="Avez-vous bien envoyé cette candidature ? Le dossier ne sera plus modifiable."
        />
      </header>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {pdf ? (
          <>
            <a href={`/queue/${id}/pdf`} className="button button-primary">
              Télécharger le CV
            </a>
            <span className="text-soft text-sm wrap-anywhere">{pdf.fileName}</span>
          </>
        ) : (
          <p className="text-danger text-sm">PDF introuvable : préparez le dossier à nouveau</p>
        )}
        {offer.applyUrl !== null && (
          <a href={offer.applyUrl} target="_blank" rel="noreferrer" className="button">
            Ouvrir l’annonce
          </a>
        )}
      </div>
      <div className="border-line mt-6 grid gap-x-12 gap-y-6 border-t pt-6 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          <Copyable title="E-mail" text={email.body}>
            <dl className="mb-3 grid gap-2 text-sm">
              {offer.applyEmail !== null && <CopyRow label="À" value={offer.applyEmail} />}
              <CopyRow label="Objet" value={email.subject} />
            </dl>
          </Copyable>
          {coverLetter && <Copyable title="Lettre" text={letterText(coverLetter)} />}
        </div>
        <section>
          <h3 className="font-medium">Réponses fréquentes</h3>
          <dl className="mt-3 grid gap-2 text-sm">
            {answers.map((answer) => (
              <CopyRow key={answer.label} {...answer} />
            ))}
          </dl>
        </section>
      </div>
    </article>
  );
}

function Copyable({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h3 className="font-medium">{title}</h3>
        <CopyButton text={text} label="Copier le texte" />
      </div>
      {children}
      <p className="bg-page rounded-lg p-4 text-sm wrap-anywhere whitespace-pre-line">{text}</p>
    </section>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[72px_1fr_auto] sm:grid-cols-[104px_1fr_auto] items-center gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line">{value}</dd>
      <dd>
        <CopyButton text={value} />
      </dd>
    </div>
  );
}
