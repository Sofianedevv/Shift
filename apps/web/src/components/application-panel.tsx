import type { ApplicationStatus, ApplicationView, JobDetail, ResumeMode } from '@shift/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { changeStatus, prepareApplication } from '../lib/actions';
import { letterText, stageOf } from '../lib/application';
import { ActionForm } from './action-form';
import { AutoRefresh } from './auto-refresh';
import { DesignChoice } from './design-choice';
import { EditsReview, LetterReview, ResumeReview } from './document-review';
import { Badge, type Tone } from './ui/badge';
import { CopyButton } from './ui/copy-button';
import { Disclosure } from './ui/disclosure';
import { Icon } from './ui/icon';

const STATUS_BADGES: Partial<Record<ApplicationStatus, [Tone, string]>> = {
  PREPARING: ['warn', 'En cours'],
  READY_TO_SEND: ['good', 'Prêt'],
  SENT: ['neutral', 'Envoyé'],
};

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
  const badge = application && STATUS_BADGES[application.status];
  return (
    <section aria-labelledby="application" className="panel p-5 lg:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="application">Votre dossier</h2>
        {badge && <Badge tone={badge[0]}>{badge[1]}</Badge>}
      </div>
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
            <nav
              aria-label="Documents"
              className="tab-list border-line relative mt-6 flex gap-5 border-b"
            >
              <DocumentTab job={job} current={!showLetter} label="CV" />
              <DocumentTab job={job} current={showLetter} label="Lettre" document="letter" />
              <span aria-hidden className="tab-mark -mb-px" />
            </nav>
          )}
          {letter && showLetter ? (
            <>
              {accepted && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {application && revision.pdf?.letterFileName && (
                    <a href={`/queue/${application.id}/letter`} className="button">
                      <Icon name="download" />
                      Télécharger la lettre
                    </a>
                  )}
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
      className="text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent -mb-px flex h-10 items-center border-b-2 border-transparent font-medium transition-colors"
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
      <p>
        Vos critères de recherche écartent cette offre.{' '}
        <Link href="/profile#contraintes" className="link">
          Modifiez-les
        </Link>{' '}
        pour préparer un dossier.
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
      {mode === 'TAILORED' && <DesignChoice />}
      {mode !== 'IMPORTED' && !job.asksForCoverLetter && (
        <label className="flex gap-2">
          <input
            type="checkbox"
            name="coverLetter"
            className="accent-accent mt-0.5 size-4 shrink-0"
          />
          Rédiger aussi une lettre, que l’offre ne demande pas
        </label>
      )}
    </ActionForm>
  );
  return (
    <div className="divide-line grid divide-y *:py-5 *:first:pt-0 *:last:pb-0">
      {job.asksForCoverLetter && (
        <p>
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
        title={resumeName === null ? 'Créer un CV' : 'Créer un autre CV'}
        action={generate(
          'TAILORED',
          resumeName === null ? 'Créer mon CV' : 'Créer un nouveau CV',
          resumeName === null,
        )}
      >
        <p>
          L’IA compose un {resumeName === null ? 'CV' : 'document différent'} à partir de votre
          profil, dans le design de votre choix.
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
    <section className="grid gap-3">
      <div>
        <h3 className="font-medium">{title}</h3>
        <div className="text-soft mt-1 max-w-[65ch] wrap-anywhere">{children}</div>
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
        <p className="text-soft mt-1">Vous pouvez quitter cette page, le travail continue</p>
      </div>
    );
  }
  if (stage.kind === 'failed') {
    return (
      <>
        <p role="alert" className="text-danger">
          La préparation a échoué. {stage.reason}
        </p>
        {/* La même demande : mode, design et lettre. */}
        <ActionForm
          action={prepareApplication.bind(null, job.id, revision.resumeMode)}
          submitLabel="Réessayer"
          pendingLabel="Mise en file…"
          primary
        >
          <input type="hidden" name="design" value={revision.design} />
          {revision.withCoverLetter && <input type="hidden" name="coverLetter" value="on" />}
        </ActionForm>
        <Disclosure label="Faire un autre choix de CV">
          <div className="border-line mt-4 border-t pt-5">
            <Prepare job={job} resumeName={resumeName} />
          </div>
        </Disclosure>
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
          <ul className="mt-2 grid gap-2">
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
      <div className="flex gap-2">
        <Icon name="check" className="text-good mt-0.5" />
        <div className="min-w-0">
          <p className="font-medium">
            {revision.resumeMode === 'IMPORTED'
              ? 'Votre CV importé, tel quel'
              : 'Contrôle réussi : nombres et noms retrouvés dans les sources citées'}
          </p>
          <p className="text-soft mt-1 wrap-anywhere">
            {revision.resumeMode === 'IMPORTED'
              ? revision.pdf?.fileName
              : 'Une exagération sans chiffre ni nom lui échappe. Relisez chaque phrase face à sa source.'}
          </p>
        </div>
      </div>
      {revision.issues.length > 0 && (
        <Disclosure label="Certaines réécritures ont été refusées : votre texte d’origine est resté en place">
          <ul className="mt-2 grid gap-2">
            {revision.issues.map(({ text, reason }, index) => (
              <li key={index}>
                {text}
                <span className="text-soft block">{reason}</span>
              </li>
            ))}
          </ul>
        </Disclosure>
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
            Voir dans la file d’envoi
          </Link>
        )}
        <a href={`/queue/${id}/pdf`} className="button">
          <Icon name="download" />
          Télécharger le CV
        </a>
      </div>
      {status === 'SENT' ? (
        <p className="text-soft">Le dossier n’est plus modifiable une fois envoyé</p>
      ) : (
        <Disclosure label="Changer de CV ou préparer une nouvelle version">
          <div className="border-line mt-4 border-t pt-5">
            <Prepare
              job={job}
              resumeName={resumeName}
              confirmation="Ce choix remplacera le dossier actuel. Continuer ?"
            />
          </div>
        </Disclosure>
      )}
    </>
  );
}
