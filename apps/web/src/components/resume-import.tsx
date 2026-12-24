'use client';

import type { ResumeDraft } from '@shift/shared';
import type { TransitionStartFunction } from 'react';
import { readResumeImport, startResumeImport } from '../lib/actions';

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

export type ImportOutcome = { notes: string[] } & (
  | { error: string }
  /** Éléments incomplets, non enregistrés. */
  | { missing: number }
);

/** Lit un CV ; `onResult` reçoit son contenu, ou un message en cas d'échec. */
export function ResumeImport({
  pending,
  startTransition,
  onStart,
  onResult,
}: {
  pending: boolean;
  startTransition: TransitionStartFunction;
  onStart: () => void;
  onResult: (result: ResumeDraft | string) => Promise<void>;
}) {
  return (
    <section className="panel p-6">
      <h2>Importer un CV</h2>
      <p id="resume-help" className="text-soft mt-1 max-w-[65ch] text-sm">
        PDF de 5 Mo au plus. Son texte est envoyé au fournisseur du modèle, sans les coordonnées
        reconnues. Le profil est enregistré aussitôt et les offres reclassées, ce que le fournisseur
        facture. Ce que vous avez déjà saisi est conservé.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          onStart();
          startTransition(async () => {
            await onResult(await readResume(form));
          });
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
          {pending ? 'Lecture du CV…' : 'Importer et enregistrer'}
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
