import type { JobDetail } from '@shift/shared';

/** Une absence de score a toujours un motif : l'afficher évite de la lire comme un zéro. */
export function Score({ match }: { match: JobDetail['match'] }) {
  if (match?.score != null) {
    return (
      <p>
        <span className="text-[28px] leading-8 font-medium tabular-nums">
          {Math.round(match.score)}
        </span>
        <span className="text-muted text-sm"> / 100</span>
      </p>
    );
  }
  const reason = match?.discarded ? 'Écartée' : match?.scoreFailure ? 'Score refusé' : 'Non notée';
  return <p className="text-muted text-sm leading-8">{reason}</p>;
}
