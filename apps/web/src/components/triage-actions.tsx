'use client';

import type { TriageDecision } from '@shift/shared';
import Link from 'next/link';
import { startTransition, useOptimistic, useState } from 'react';
import { triageOffer } from '../lib/actions';

const DECISIONS = [
  ['KEPT', 'Garder'],
  ['PASSED', 'Passer'],
] as const;

/** Le choix s'affiche aussitôt ; un refus de l'API rétablit l'état enregistré. */
export function TriageActions({
  jobId,
  title,
  triage,
  prepare = false,
}: {
  jobId: string;
  title: string;
  triage: TriageDecision | null;
  /** Lien vers le dossier, inutile sur la page de l'offre. */
  prepare?: boolean;
}) {
  const [current, setCurrent] = useOptimistic(triage);
  const [error, setError] = useState<string | null>(null);

  const decide = (decision: TriageDecision | null) => {
    startTransition(async () => {
      setCurrent(decision);
      const result = await triageOffer(jobId, decision);
      setError(result?.error ?? null);
    });
  };

  return (
    <div role="group" aria-label={`Trier : ${title}`} className="relative grid gap-2">
      <div className="flex flex-wrap gap-2">
        {DECISIONS.map(([decision, label]) => (
          <button
            key={decision}
            type="button"
            aria-pressed={current === decision}
            className="button aria-pressed:border-accent aria-pressed:text-accent px-3"
            onClick={() => {
              decide(current === decision ? null : decision);
            }}
          >
            {label}
          </button>
        ))}
        {prepare && (
          <Link href={`/jobs/${jobId}#application`} className="button px-3">
            Préparer
          </Link>
        )}
      </div>
      {error !== null && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
