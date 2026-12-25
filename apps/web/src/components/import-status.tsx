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
    return 'Offre ajoutée. Elle prend sa place dans la liste selon son score, sauf si vos critères l’écartent.';
  }
  if (duplicateCount > 0) return 'Cette offre était déjà connue.';
  return 'Cette page ne contient pas d’offre complète. Collez plutôt le texte de l’annonce.';
}

export function ImportStatus({ run }: { run: IngestionRunView }) {
  return (
    <p
      role="status"
      className={`border-line bg-card border-b px-4 py-3 lg:px-6 ${run.status === 'FAILED' ? 'text-danger' : ''}`}
    >
      {describe(run)}
    </p>
  );
}
