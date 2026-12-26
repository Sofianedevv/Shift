'use client';

import type { MasterProfileView, ResumeDraft } from '@shift/shared';
import { keepResume, readResumeImport, startResumeImport } from '../lib/actions';
import { formatDay } from '../lib/labels';
import { resumeFile } from '../lib/validation';
import { Disclosure } from './ui/disclosure';
import { Icon } from './ui/icon';

const POLL_MS = 1_500;
const MAX_WAIT_MS = 5 * 60_000;

/** Attend la lecture faite par le worker ; rend un message en cas d'échec. */
async function readResume(form: FormData): Promise<ResumeDraft | string> {
  let result = await startResumeImport(form);
  const deadline = Date.now() + MAX_WAIT_MS;
  while (!('error' in result)) {
    if (result.draft) return result.draft;
    if (result.status === 'FAILED') return result.failureReason ?? 'Lecture impossible.';
    if (Date.now() > deadline) return 'La lecture ne répond pas : vérifiez que le worker tourne.';
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    result = await readResumeImport(result.id);
  }
  return result.error;
}

/** `retry` : le fichier est bon, seule sa lecture est à relancer. */
export type UploadFailure = { error: string; retry?: FormData };

/** Conserve le fichier avant de le lire : un échec du modèle ne le perd pas. */
export async function uploadResume(file: FormData): Promise<ResumeDraft | UploadFailure> {
  // Next refuse sans motif un envoi trop lourd, et toute la page est perdue : vérifier avant.
  const checked = resumeFile(file);
  if (typeof checked === 'string') return { error: checked };
  const failure = await keepResume(file);
  if (failure) return failure;
  const draft = await readResume(file);
  return typeof draft === 'string'
    ? {
        error: `Votre CV est conservé, mais le profil n’a pas été rempli. ${draft}`,
        retry: file,
      }
    : draft;
}

export type ImportOutcome = { notes: string[] } & (
  | UploadFailure
  /** Éléments incomplets, non enregistrés. */
  | { missing: number }
);

/** CV conservé sur le profil, et de quoi l'importer ou le remplacer. */
export function ResumeImport({
  resume,
  pending,
  onSubmit,
}: {
  resume: MasterProfileView['resume'];
  pending: boolean;
  onSubmit: (file: FormData) => void;
}) {
  const upload = (
    <>
      <p id="resume-help" className="text-soft mt-2 max-w-[65ch]">
        {resume
          ? 'Un nouveau PDF remplace celui-ci et complète votre profil.'
          : 'Votre PDF, de 5 Mo au plus, est conservé ici pour vos candidatures et remplit votre profil.'}{' '}
        Son texte est envoyé à un service d’IA, sans les coordonnées reconnues, puis les offres sont
        reclassées : ces deux étapes consomment du crédit d’IA. Ce que vous avez déjà saisi est
        conservé.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(new FormData(event.currentTarget));
        }}
      >
        <input
          type="file"
          name="resume"
          accept="application/pdf"
          required
          disabled={pending}
          aria-label="CV au format PDF"
          aria-describedby="resume-help"
          className="control file:bg-raised h-9 max-w-sm p-0 leading-[34px] file:mr-3 file:h-full file:cursor-pointer file:rounded-l-lg file:border-0 file:px-3 file:font-medium"
        />
        <button type="submit" disabled={pending} className="button">
          {pending ? 'Lecture du CV…' : resume ? 'Remplacer le CV' : 'Importer et enregistrer'}
        </button>
      </form>
      <p role="status" className="text-soft">
        {pending && <span className="mt-3 block">Cela peut prendre une minute</span>}
      </p>
    </>
  );
  if (!resume) {
    return (
      <section className="panel p-5 lg:px-6">
        <h2>Importer un CV</h2>
        {upload}
      </section>
    );
  }
  return (
    <section aria-label="Votre CV" className="panel px-5 py-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-52 wrap-anywhere">
          <span className="font-medium">{resume.fileName}</span>
          <span className="text-muted block text-[13px]">
            Importé le{' '}
            <time dateTime={resume.importedAt} className="num">
              {formatDay(resume.importedAt)}
            </time>
          </span>
        </p>
        <a href="/profile/resume" target="_blank" rel="noreferrer" className="button">
          Ouvrir le PDF
          <Icon name="external" />
        </a>
      </div>
      {/* Une lecture en cours reste visible. */}
      <Disclosure className="mt-1" label="Remplacer ce CV" open={pending || undefined}>
        {upload}
      </Disclosure>
    </section>
  );
}

export function ImportReport({
  outcome,
  onRetry,
}: {
  outcome: ImportOutcome;
  onRetry: (file: FormData) => void;
}) {
  const retry = 'error' in outcome ? outcome.retry : undefined;
  return (
    <div className="panel mt-4 px-5 py-4 lg:px-6">
      {'error' in outcome ? (
        <p className="text-danger">{outcome.error}</p>
      ) : (
        <p className="font-medium">Informations du CV enregistrées dans votre profil</p>
      )}
      {retry && (
        <button
          type="button"
          className="button mt-3"
          onClick={() => {
            onRetry(retry);
          }}
        >
          Réessayer
        </button>
      )}
      {'missing' in outcome && outcome.missing > 0 && (
        <p className="text-danger mt-1">
          {outcome.missing > 1
            ? `${String(outcome.missing)} éléments incomplets ne sont pas enregistrés : complétez-les ci-dessous`
            : '1 élément incomplet n’est pas enregistré : complétez-le ci-dessous'}
        </p>
      )}
      {outcome.notes.length > 0 && (
        <ul className="text-warn mt-2 grid list-disc gap-1 pl-5">
          {outcome.notes.map((note, index) => (
            <li key={index}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
