'use client';

import type { MasterProfileView, ResumeDraft } from '@shift/shared';
import { readResumeImport, startResumeImport } from '../lib/actions';

const POLL_MS = 1_500;
const MAX_WAIT_MS = 5 * 60_000;

/** Attend la lecture faite par le worker ; rend un message en cas d'échec. */
export async function readResume(form: FormData): Promise<ResumeDraft | string> {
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

export type ImportOutcome = { notes: string[] } & (
  | { error: string }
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
  return (
    <section className="panel p-6">
      <h2>{resume ? 'Votre CV' : 'Importer un CV'}</h2>
      {resume && (
        <div className="border-line mt-4 border-b pb-4">
          <p className="font-medium wrap-anywhere">{resume.fileName}</p>
          <p className="text-muted text-sm">
            Importé le{' '}
            {new Date(resume.importedAt).toLocaleDateString('fr-FR', {
              dateStyle: 'long',
              timeZone: 'Europe/Paris',
            })}
          </p>
          <a href="/profile/resume" target="_blank" rel="noreferrer" className="button mt-3">
            Ouvrir le PDF
          </a>
        </div>
      )}
      <p id="resume-help" className="text-soft mt-3 max-w-[65ch] text-sm">
        {resume
          ? 'Un nouveau PDF remplace celui-ci et complète votre profil.'
          : 'Votre PDF, de 5 Mo au plus, est conservé ici pour vos candidatures et remplit votre profil.'}{' '}
        Son texte est envoyé au fournisseur du modèle, sans les coordonnées reconnues. Les offres
        sont ensuite reclassées, ce que le fournisseur facture. Ce que vous avez déjà saisi est
        conservé.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-3"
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
          className="control max-w-sm"
        />
        <button type="submit" disabled={pending} className="button">
          {pending ? 'Lecture du CV…' : resume ? 'Remplacer le CV' : 'Importer et enregistrer'}
        </button>
      </form>
      <div role="status" className="text-sm">
        {pending && <p className="text-soft mt-3">Cela peut prendre une minute</p>}
      </div>
    </section>
  );
}

export function ImportReport({ outcome }: { outcome: ImportOutcome }) {
  return (
    <div className="panel mb-6 p-6 text-sm">
      {'error' in outcome ? (
        <p className="text-danger">{outcome.error}</p>
      ) : (
        <p className="font-medium">Informations du CV enregistrées dans votre profil</p>
      )}
      {'missing' in outcome && outcome.missing > 0 && (
        <p className="text-danger mt-1">
          {outcome.missing > 1
            ? `${String(outcome.missing)} éléments incomplets ne sont pas enregistrés : complétez-les ci-dessous`
            : '1 élément incomplet n’est pas enregistré : complétez-le ci-dessous'}
        </p>
      )}
      {outcome.notes.length > 0 && (
        <ul className="text-missing mt-2 grid list-disc gap-1 pl-5">
          {outcome.notes.map((note, index) => (
            <li key={index}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
