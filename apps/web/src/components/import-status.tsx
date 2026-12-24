import type { IngestionRunView } from '@shift/shared';

function describe({
  status,
  failureReason,
  createdCount,
  duplicateCount,
}: IngestionRunView): string {
  if (status === 'FAILED') return `Import impossible : ${failureReason ?? 'motif inconnu.'}`;
  if (status !== 'SUCCEEDED') return 'Lecture de la page de l’offre…';
  if (createdCount > 0) {
    return 'Offre ajoutée. Si elle n’apparaît pas ci-dessous, vos critères l’ont écartée.';
  }
  if (duplicateCount > 0) return 'Cette offre était déjà dans votre liste.';
  return 'Cette page ne contient pas d’offre complète. Collez plutôt le texte de l’annonce.';
}

export function ImportStatus({ run }: { run: IngestionRunView }) {
  return (
    <p
      role="status"
      className={`panel mt-6 px-4 py-3 text-sm ${run.status === 'FAILED' ? 'text-danger' : ''}`}
    >
      {describe(run)}
    </p>
  );
}
