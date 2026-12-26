import { canPrepare, canTriage, type Gate, type Job } from '../lib/filters';
import { PREPARE_LABEL } from './offer-panel';
import { Kbd } from './ui/kbd';

/** Seuls les gestes possibles sur l'offre choisie sont annoncés. */
function hintsFor(
  job: Job,
  hasResume: boolean,
  gate: Gate,
  enabled: boolean,
): [keys: string[], label: string][] {
  const moves: [string[], string][] = [
    [['↑', '↓'], 'Parcourir'],
    [['Entrée'], 'Lire'],
  ];
  if (!enabled) return moves;
  if (canTriage(job)) {
    moves.push([['S'], job.triage === 'KEPT' ? 'Retirer des favoris' : 'Ajouter aux favoris']);
  }
  if (gate) moves.push([['P'], PREPARE_LABEL]);
  else if (canPrepare(job)) moves.push([['P'], hasResume ? 'Optimiser mon CV' : 'Créer un CV']);
  else if (job.status !== 'NEW') moves.push([['P'], 'Ouvrir le dossier']);
  return [...moves, [['/', 'Ctrl K'], 'Rechercher']];
}

export function ShortcutHints({
  job,
  hasResume,
  gate,
  enabled,
  onToggle,
}: {
  job: Job;
  hasResume: boolean;
  gate: Gate;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-line text-muted hidden h-9 shrink-0 items-center gap-5 border-t px-6 text-xs lg:flex">
      {/* Faute de place, le dernier rappel passe à la ligne, hors de vue : le bouton reste. */}
      <div className="flex h-5 min-w-0 flex-1 flex-wrap gap-x-5 overflow-hidden">
        {hintsFor(job, hasResume, gate, enabled).map(([keys, label]) => (
          <span key={label} className="flex items-center gap-1.5 whitespace-nowrap">
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
            {label}
          </span>
        ))}
      </div>
      <button type="button" className="link cursor-pointer whitespace-nowrap" onClick={onToggle}>
        {enabled ? 'Désactiver les raccourcis' : 'Activer les raccourcis'}
      </button>
    </div>
  );
}
