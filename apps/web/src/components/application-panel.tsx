import type { ApplicationView, JobDetail, ResumeMode } from '@shift/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { changeStatus, prepareApplication } from '../lib/actions';
import { letterText, stageOf } from '../lib/application';
import { ActionForm } from './action-form';
import { AutoRefresh } from './auto-refresh';
import { CopyButton } from './copy-button';
import { EditsReview, LetterReview, ResumeReview } from './document-review';

export function ApplicationPanel({
  job,
  application,
  resumeName,
  showLetter,
}: {
  job: JobDetail;
  application: ApplicationView | null;
  /** Nom du CV importé, s'il y en a un. */
  resumeName: string | null;
  showLetter: boolean;
}) {
  const revision = application?.revision;
  const letter = revision?.content?.coverLetter ?? null;
  const accepted = revision?.verdict === 'ACCEPTED';
  return (
    <section aria-labelledby="application" className="panel p-6">
      <h2 id="application" className="scroll-mt-6">
        Votre dossier
      </h2>
      <div className="mt-4 grid gap-4">
        {application ? (
          <Progress job={job} application={application} resumeName={resumeName} />
        ) : (
          <Prepare job={job} resumeName={resumeName} />
        )}
      </div>
      {revision?.content && (
        <>
          {letter && (
            <nav aria-label="Documents" className="border-line mt-6 flex gap-6 border-b text-sm">
              <DocumentTab job={job} current={!showLetter} label="CV" />
              <DocumentTab job={job} current={showLetter} label="Lettre" document="letter" />
            </nav>
          )}
          {letter && showLetter ? (
            <>
              {accepted && (
                <div className="mt-4">
                  <CopyButton text={letterText(letter)} label="Copier la lettre" />
                </div>
              )}
              <LetterReview letter={letter} revision={revision} />
            </>
          ) : (
            <>
              {revision.content.edits && (
                <EditsReview edits={revision.content.edits} revision={revision} />
              )}
              {revision.content.resume && (
                <ResumeReview resume={revision.content.resume} revision={revision} />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function DocumentTab({
  job,
  current,
  label,
  document,
}: {
  job: JobDetail;
  current: boolean;
  label: string;
  document?: 'letter';
}) {
  return (
    <Link
      href={{ pathname: `/jobs/${job.id}`, query: document && { document } }}
      scroll={false}
      aria-current={current ? 'page' : undefined}
      className="text-soft aria-[current=page]:border-ink aria-[current=page]:text-ink -mb-px border-b-2 border-transparent py-2 font-medium"
    >
      {label}
    </Link>
  );
}

/** Choix du CV à envoyer : le CV importé, optimisé ou tel quel, ou un autre CV. */
function Prepare({
  job,
  resumeName,
  confirmation,
}: {
  job: JobDetail;
  resumeName: string | null;
  confirmation?: string;
}) {
  if (job.match?.discarded) {
    return (
      <p className="text-missing text-sm">
        Vos critères de recherche écartent cette offre. Modifiez-les dans le CV maître pour préparer
        un dossier.
      </p>
    );
  }
  const generate = (mode: ResumeMode, label: string, primary: boolean) => (
    <ActionForm
      action={prepareApplication.bind(null, job.id, mode)}
      submitLabel={label}
      pendingLabel="Mise en file…"
      primary={primary}
      {...(confirmation !== undefined && { confirmation })}
    >
      {mode !== 'IMPORTED' && !job.asksForCoverLetter && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="coverLetter" className="accent-accent size-4" />
          Rédiger aussi une lettre, que l’offre ne demande pas
        </label>
      )}
    </ActionForm>
  );
  return (
    <div className="grid gap-4">
      {job.asksForCoverLetter && (
        <p className="text-sm">
          Cette offre demande une lettre : elle est rédigée aussi, sauf si vous envoyez votre CV tel
          quel.
        </p>
      )}
      {resumeName === null ? (
        <Choice title="Optimiser mon CV pour cette offre">
          <p>
            Aucun CV conservé.{' '}
            <Link href="/profile" className="link">
              Importez-le dans votre profil
            </Link>{' '}
            pour l’optimiser ou l’envoyer tel quel.
          </p>
        </Choice>
      ) : (
        <>
          <Choice
            title="Optimiser mon CV pour cette offre"
            action={generate('OPTIMIZED', 'Optimiser mon CV', true)}
          >
            <p>
              L’IA réécrit le titre, l’accroche et les réalisations de{' '}
              <a href="/profile/resume" target="_blank" rel="noreferrer" className="link">
                {resumeName}
              </a>{' '}
              pour viser ce poste. Votre mise en page ne change pas, et seules les technologies de
              votre profil sont citées. Vous relisez chaque changement avant de valider.
            </p>
          </Choice>
          <Choice
            title="Envoyer mon CV tel quel"
            action={generate('IMPORTED', 'Utiliser ce CV', false)}
          >
            <p>Sans IA. Le dossier est prêt à envoyer aussitôt.</p>
          </Choice>
        </>
      )}
      <Choice
        title="Créer un autre CV"
        action={generate('TAILORED', 'Créer un nouveau CV', resumeName === null)}
      >
        <p>
          L’IA compose un document différent à partir de votre profil, dans la mise en page de
          Shift.
        </p>
      </Choice>
    </div>
  );
}

function Choice({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-line grid gap-3 rounded-lg border p-4">
      <div>
        <h3 className="font-medium">{title}</h3>
        <div className="text-soft mt-1 text-sm wrap-anywhere">{children}</div>
      </div>
      {action}
    </section>
  );
}

function Progress({
  job,
  application,
  resumeName,
}: {
  job: JobDetail;
  application: ApplicationView;
  resumeName: string | null;
}) {
  const { id, status, revision } = application;
  const stage = stageOf(revision);
  if (stage.kind === 'working') {
    return (
      <div role="status">
        <AutoRefresh />
        <p className="font-medium">{stage.label}…</p>
        <p className="text-soft mt-1 text-sm">
          Vous pouvez quitter cette page, le travail continue.
        </p>
      </div>
    );
  }
  if (stage.kind === 'failed') {
    return (
      <>
        <p role="alert" className="text-danger">
          La préparation a échoué : {stage.reason}
        </p>
        <Prepare job={job} resumeName={resumeName} />
      </>
    );
  }
  if (stage.kind === 'rejected') {
    return (
      <>
        <div role="alert">
          <p className="text-danger font-medium">
            Contrôle refusé : ce contenu ne peut pas être envoyé
          </p>
          <ul className="mt-2 grid gap-2 text-sm">
            {revision.issues.map(({ text, reason }, index) => (
              <li key={index}>
                {text}
                <span className="text-danger block">{reason}</span>
              </li>
            ))}
          </ul>
        </div>
        <Prepare job={job} resumeName={resumeName} />
      </>
    );
  }
  return (
    <>
      <div>
        <p className="text-accent font-medium">
          {revision.resumeMode === 'IMPORTED'
            ? 'Votre CV importé, tel quel'
            : 'Contrôle réussi : nombres et noms retrouvés dans les sources citées'}
        </p>
        <p className="text-soft mt-1 text-sm wrap-anywhere">
          {revision.resumeMode === 'IMPORTED'
            ? revision.pdf?.fileName
            : 'Une exagération sans chiffre ni nom lui échappe. Relisez chaque phrase face à sa source.'}
        </p>
      </div>
      {revision.issues.length > 0 && (
        <details className="text-sm">
          <summary className="text-missing cursor-pointer">
            Certaines réécritures ont été refusées : votre texte d’origine est resté en place
          </summary>
          <ul className="mt-2 grid gap-2">
            {revision.issues.map(({ text, reason }, index) => (
              <li key={index}>
                {text}
                <span className="text-soft block">{reason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap items-start gap-3">
        {status === 'PREPARING' && (
          <ActionForm
            action={changeStatus.bind(null, id, revision.id, 'READY_TO_SEND')}
            submitLabel="Valider ce dossier"
            pendingLabel="Validation…"
            primary
          />
        )}
        {status === 'READY_TO_SEND' && (
          <Link href="/queue" className="button button-primary">
            Voir dans « Prêt à envoyer »
          </Link>
        )}
        <a href={`/queue/${id}/pdf`} className="button">
          Télécharger le PDF
        </a>
      </div>
      {status === 'SENT' ? (
        <p className="text-soft text-sm">Candidature envoyée. Le dossier n’est plus modifiable.</p>
      ) : (
        <details className="text-sm">
          <summary className="text-soft cursor-pointer">
            Changer de CV ou préparer une nouvelle version
          </summary>
          <div className="mt-3">
            <Prepare
              job={job}
              resumeName={resumeName}
              confirmation="Ce choix remplacera le dossier actuel. Continuer ?"
            />
          </div>
        </details>
      )}
    </>
  );
}
