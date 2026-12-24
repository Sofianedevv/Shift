import type { ApplicationView, JobDetail } from '@shift/shared';
import Link from 'next/link';
import { changeStatus, prepareApplication } from '../lib/actions';
import { letterText, stageOf } from '../lib/application';
import { ActionForm } from './action-form';
import { AutoRefresh } from './auto-refresh';
import { CopyButton } from './copy-button';
import { LetterReview, ResumeReview } from './document-review';

export function ApplicationPanel({
  job,
  application,
  showLetter,
}: {
  job: JobDetail;
  application: ApplicationView | null;
  showLetter: boolean;
}) {
  const revision = application?.revision;
  const letter = revision?.content?.coverLetter ?? null;
  const accepted = revision?.verdict === 'ACCEPTED';
  return (
    <section aria-labelledby="application" className="panel p-6">
      <h2 id="application">Votre dossier</h2>
      <div className="mt-4 grid gap-4">
        {application ? (
          <Progress job={job} application={application} />
        ) : (
          <>
            <p className="text-soft">
              Le CV est rédigé à partir de votre CV maître. Chaque phrase cite ses sources, puis un
              contrôle automatique vérifie les nombres et les noms.
            </p>
            <Prepare job={job} label="Préparer le dossier" primary />
          </>
        )}
      </div>
      {revision?.content && (
        <>
          {letter && (
            <nav aria-label="Documents" className="border-line mt-6 flex gap-6 border-b text-sm">
              <DocumentTab job={job} current={!showLetter} label="CV adapté" />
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
            <ResumeReview resume={revision.content.resume} revision={revision} />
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

function Prepare({
  job,
  label,
  primary = false,
  confirmation,
}: {
  job: JobDetail;
  label: string;
  primary?: boolean;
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
  return (
    <ActionForm
      action={prepareApplication.bind(null, job.id)}
      submitLabel={label}
      pendingLabel="Mise en file…"
      primary={primary}
      {...(confirmation !== undefined && { confirmation })}
    >
      {job.asksForCoverLetter ? (
        <p className="text-sm">Cette offre demande une lettre : elle sera rédigée aussi.</p>
      ) : (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="coverLetter" className="accent-accent size-4" />
          Rédiger aussi une lettre, que l’offre ne demande pas
        </label>
      )}
    </ActionForm>
  );
}

function Progress({ job, application }: { job: JobDetail; application: ApplicationView }) {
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
        <Prepare job={job} label="Réessayer" primary />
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
        <Prepare job={job} label="Préparer à nouveau" primary />
      </>
    );
  }
  return (
    <>
      <div>
        <p className="text-accent font-medium">
          Contrôle réussi : nombres et noms retrouvés dans les sources citées
        </p>
        <p className="text-soft mt-1 text-sm">
          Une exagération sans chiffre ni nom lui échappe. Relisez chaque phrase face à sa source.
        </p>
      </div>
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
          <summary className="text-soft cursor-pointer">Préparer une nouvelle version</summary>
          <div className="mt-3">
            <Prepare
              job={job}
              label="Préparer à nouveau"
              confirmation="La nouvelle version remplacera celle-ci, qu’il faudra valider de nouveau. Continuer ?"
            />
          </div>
        </details>
      )}
    </>
  );
}
