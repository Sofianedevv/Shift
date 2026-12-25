import type { MatchBreakdown } from '@shift/shared';
import { CRITERION_LABELS } from '../lib/labels';

const CRITERIA = ['skills', 'role', 'experience', 'contract'] as const;

function skillsReason({ matched, missing }: MatchBreakdown['breakdown']['skills']): string {
  const asked = matched.length + missing.length;
  if (asked === 0) return 'Aucune technologie reconnue dans l’offre';
  return `${String(matched.length)} sur ${String(asked)} dans votre CV`;
}

/** Les quatre critères du score ; le total affiché ne compte que ceux qui sont notés. */
export function ScoreBreakdown({ breakdown }: Pick<MatchBreakdown, 'breakdown'>) {
  return (
    <dl className="grid gap-3 text-sm">
      {CRITERIA.map((key) => {
        const { score, max } = breakdown[key];
        const reason = key === 'skills' ? skillsReason(breakdown.skills) : breakdown[key].reason;
        return (
          <div
            key={key}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[104px_96px_64px_minmax(0,1fr)]"
          >
            <dt className="font-medium">{CRITERION_LABELS[key]}</dt>
            <dd aria-hidden className="bg-raised hidden h-1 rounded-sm sm:block">
              <div
                className="bg-accent h-full rounded-sm"
                style={{ width: `${String((100 * (score ?? 0)) / max)}%` }}
              />
            </dd>
            <dd className="text-right tabular-nums">
              {score === null ? (
                <span className="text-muted">Non noté</span>
              ) : (
                <>
                  {score}
                  <span className="text-muted"> / {max}</span>
                </>
              )}
            </dd>
            <dd className="text-soft col-span-2 sm:col-span-1">{reason}</dd>
          </div>
        );
      })}
    </dl>
  );
}
