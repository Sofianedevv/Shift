import type { JobDetail, MatchLabel } from '@shift/shared';
import { MATCH_LABELS } from '../lib/labels';

const TONES: Record<MatchLabel, string> = {
  EXCELLENT: 'text-accent',
  GOOD: 'text-accent',
  PARTIAL: 'text-ink',
  LOW: 'text-muted',
};

export function Score({ match }: { match: JobDetail['match'] }) {
  if (match === null) return <p className="text-muted text-sm">En cours de lecture</p>;
  return (
    <p className={TONES[match.label]}>
      <span className="block text-[32px] leading-9 font-medium tabular-nums">
        {match.totalScore}
        <span className="text-lg"> %</span>
      </span>
      <span className="text-sm">{MATCH_LABELS[match.label]}</span>
    </p>
  );
}
