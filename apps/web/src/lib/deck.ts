import type { JobFeed, TriageDecision } from '@shift/shared';

export type Job = JobFeed['items'][number];
export type Swipe = { job: Job; decision: TriageDecision };

/** Distance en pixels à partir de laquelle relâcher la carte vaut décision. */
const THRESHOLD = 110;

export function decisionOf(offset: number): TriageDecision | null {
  if (Math.abs(offset) < THRESHOLD) return null;
  return offset > 0 ? 'KEPT' : 'PASSED';
}

/**
 * Cartes restantes. Le serveur peut renvoyer une offre dont le tri est encore en route, ou ne plus
 * renvoyer celle que l'utilisateur vient de reprendre.
 */
export function remaining(feed: Job[], swipes: Swipe[], restored: Job[]): Job[] {
  const swiped = new Set(swipes.map(({ job }) => job.id));
  const known = new Set(restored.map(({ id }) => id));
  return [...restored, ...feed.filter(({ id }) => !known.has(id))].filter(
    ({ id }) => !swiped.has(id),
  );
}
