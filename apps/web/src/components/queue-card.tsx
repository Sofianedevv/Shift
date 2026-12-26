import type { QueuedApplication } from '@shift/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { letterText } from '../lib/application';
import { SentButton } from './sent-button';
import { CopyButton } from './ui/copy-button';
import { Disclosure } from './ui/disclosure';
import { Icon } from './ui/icon';

/** Un dossier à envoyer : ce qui est prêt à gauche, les gestes à faire dans l'ordre à droite. */
export function QueueCard({ application }: { application: QueuedApplication }) {
  const {
    id,
    offer,
    pdf,
    resumeMode,
    email,
    answers,
    asksForCoverLetter,
    coverLetter,
    letterFileName,
  } = application;
  const letter = coverLetter && letterText(coverLetter);
  const redo = (
    <Link href={`/jobs/${offer.id}`} className="link">
      Refaire le dossier
    </Link>
  );
  return (
    <article className="panel grid gap-x-8 gap-y-4 p-5 lg:grid-cols-[minmax(0,1fr)_256px] lg:grid-rows-[auto_1fr] lg:p-6">
      <div className="min-w-0">
        <h2 className="wrap-anywhere">
          <Link href={`/jobs/${offer.id}`} className="hover:underline hover:underline-offset-4">
            {offer.title}
          </Link>
        </h2>
        <p className="text-soft">{offer.company ?? 'Entreprise non précisée'}</p>
        <ul className="mt-4 grid gap-2">
          {pdf ? (
            <Check label="CV PDF prêt">
              {pdf.fileName}
              {pdf.pageCount !== null &&
                `, ${String(pdf.pageCount)} page${pdf.pageCount > 1 ? 's' : ''}`}
            </Check>
          ) : (
            <Check missing label="CV PDF introuvable">
              {redo}
            </Check>
          )}
          {letter !== null && (
            <Check label="Lettre prête">{letterFileName ?? 'À copier dans le formulaire'}</Check>
          )}
          {letter === null && asksForCoverLetter && (
            <Check missing label="Lettre demandée, absente">
              {redo}
            </Check>
          )}
          {resumeMode === 'IMPORTED' ? (
            <Check label="CV importé, tel quel">Aucun texte généré</Check>
          ) : (
            <Check label="Anti-hallucination vérifié">
              Nombres et noms retrouvés dans votre profil
            </Check>
          )}
        </ul>
      </div>
      <ol aria-label="Envoyer cette candidature" className="grid content-start gap-4 lg:row-span-2">
        <Step number={1}>
          {pdf && (
            <a href={`/queue/${id}/pdf`} className="button justify-start">
              <Icon name="download" />
              Télécharger le CV
            </a>
          )}
          {letterFileName !== null && (
            <a href={`/queue/${id}/letter`} className="button justify-start">
              <Icon name="download" />
              Télécharger la lettre
            </a>
          )}
          {!pdf && letterFileName === null && (
            <p className="text-muted text-[13px]">Aucun fichier à télécharger</p>
          )}
        </Step>
        <Step number={2}>
          <OpenApplication offer={offer} email={email} />
          <CopyButton text={email.body} label="Copier le message" className="justify-start" />
          {letter !== null && (
            <CopyButton text={letter} label="Copier la lettre" className="justify-start" />
          )}
        </Step>
        <Step number={3}>
          <SentButton application={application} />
        </Step>
      </ol>
      <Disclosure
        label={
          letter === null
            ? 'Message et réponses aux formulaires'
            : 'Message, lettre et réponses aux formulaires'
        }
      >
        <div className="grid gap-x-10 gap-y-6 pt-3 xl:grid-cols-2">
          <div className="grid content-start gap-6">
            <section>
              <h3 className="font-medium">Message</h3>
              <dl className="mt-2 grid gap-1">
                {offer.applyEmail !== null && <CopyRow label="À" value={offer.applyEmail} />}
                <CopyRow label="Objet" value={email.subject} />
              </dl>
              <Text>{email.body}</Text>
            </section>
            {letter !== null && (
              <section>
                <h3 className="font-medium">Lettre</h3>
                <Text>{letter}</Text>
              </section>
            )}
          </div>
          <section>
            <h3 className="font-medium">Réponses fréquentes</h3>
            <dl className="mt-2 grid gap-1">
              {answers.map((answer) => (
                <CopyRow key={answer.label} {...answer} />
              ))}
            </dl>
          </section>
        </div>
      </Disclosure>
    </article>
  );
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num border-line text-soft mt-1 grid size-7 shrink-0 place-items-center rounded-full border text-[13px]">
        {number}
      </span>
      <div className="grid min-w-0 flex-1 items-center gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {children}
      </div>
    </li>
  );
}

function Check({
  label,
  missing = false,
  children,
}: {
  label: string;
  missing?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-2">
      <Icon
        name={missing ? 'minus' : 'check'}
        className={`mt-0.5 ${missing ? 'text-warn' : 'text-good'}`}
      />
      <p className="min-w-0 wrap-anywhere">
        <span className={`font-medium ${missing ? 'text-warn' : ''}`}>{label}</span>
        <span className="text-muted ml-2 text-[13px]">{children}</span>
      </p>
    </li>
  );
}

/** L'annonce d'origine ou, à défaut, un e-mail prérempli : l'envoi reste un geste de l'utilisateur. */
function OpenApplication({ offer, email }: Pick<QueuedApplication, 'offer' | 'email'>) {
  if (offer.applyUrl !== null) {
    return (
      <a
        href={offer.applyUrl}
        target="_blank"
        rel="noreferrer"
        className="button button-primary justify-start px-3"
      >
        <Icon name="external" />
        Ouvrir la candidature
      </a>
    );
  }
  if (offer.applyEmail === null) {
    return <p className="text-muted text-[13px]">L’annonce n’indique pas où postuler</p>;
  }
  const subject = encodeURIComponent(email.subject);
  // RFC 6068 : un retour à la ligne s'écrit CRLF dans le corps.
  const body = encodeURIComponent(email.body.replaceAll('\n', '\r\n'));
  return (
    <a
      href={`mailto:${encodeURIComponent(offer.applyEmail)}?subject=${subject}&body=${body}`}
      className="button button-primary justify-start px-3"
    >
      <Icon name="external" />
      Ouvrir la candidature
    </a>
  );
}

function Text({ children }: { children: string }) {
  return (
    <p className="border-line text-soft mt-3 border-l pl-4 wrap-anywhere whitespace-pre-line">
      {children}
    </p>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3">
      <dt className="text-muted text-[13px]">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line">{value}</dd>
      <dd>
        <CopyButton text={value} name={label} />
      </dd>
    </div>
  );
}
