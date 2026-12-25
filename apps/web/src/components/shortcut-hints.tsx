import { canPrepare, canTriage, type Job } from '../lib/filters';
import { Kbd } from './ui/kbd';

/** Seuls les gestes possibles sur l'offre choisie sont annoncés. */
function hintsFor(job: Job, enabled: boolean): [keys: string[], label: string][] {
  const moves: [string[], string][] = [
    [['↑', '↓'], 'Parcourir'],
    [['Entrée'], 'Lire'],
  ];
  if (!enabled) return moves;
  if (canTriage(job)) moves.push([['S'], 'Garder'], [['D'], 'Passer']);
  if (canPrepare(job)) moves.push([['P'], 'Préparer le CV']);
  else if (job.status !== 'NEW') moves.push([['P'], 'Ouvrir le dossier']);
  return [...moves, [['/', 'Ctrl K'], 'Rechercher']];
}

export function ShortcutHints({
  job,
  enabled,
  onToggle,
}: {
  job: Job;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-line text-muted hidden h-9 shrink-0 items-center gap-5 border-t px-6 text-xs lg:flex">
      {/* Faute de place, le dernier rappel passe à la ligne, hors de vue : le bouton reste. */}
      <div className="flex h-5 min-w-0 flex-1 flex-wrap gap-x-5 overflow-hidden">
        {hintsFor(job, enabled).map(([keys, label]) => (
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
