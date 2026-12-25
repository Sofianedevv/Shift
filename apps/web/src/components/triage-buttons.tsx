'use client';

import type { TriageDecision } from '@shift/shared';
import { startTransition, useOptimistic } from 'react';
import { triageOffer } from '../lib/actions';
import { useToast } from './ui/toast';

const DECISIONS = [
  { decision: 'KEPT', label: 'Garder', key: 's' },
  { decision: 'PASSED', label: 'Passer', key: 'd' },
  { decision: 'APPLIED', label: 'J’ai postulé', key: undefined },
] as const;

/** Cliquer sur le choix enfoncé l'annule ; une candidature déclarée par erreur redevient gardée. */
export function TriageButtons({
  triage,
  onDecide,
}: {
  triage: TriageDecision | null;
  onDecide: (decision: TriageDecision | null) => void;
}) {
  return (
    // Sur petit écran, une ligne à elles seules sous l'action principale et le lien de l'offre.
    <div
      role="group"
      aria-label="Trier cette offre"
      className="order-last flex basis-full gap-2 lg:order-none lg:basis-auto"
    >
      {DECISIONS.map(({ decision, label, key }) => (
        <button
          key={decision}
          type="button"
          aria-pressed={triage === decision}
          aria-keyshortcuts={key}
          className="button"
          onClick={() => {
            if (triage !== decision) onDecide(decision);
            else onDecide(decision === 'APPLIED' ? 'KEPT' : null);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Tri depuis la page de l'offre. Le choix s'affiche aussitôt ; un refus de l'API le rétablit. */
export function TriageActions({ jobId, triage }: { jobId: string; triage: TriageDecision | null }) {
  const toast = useToast();
  const [current, setCurrent] = useOptimistic(triage);
  return (
    <TriageButtons
      triage={current}
      onDecide={(decision) => {
        startTransition(async () => {
          setCurrent(decision);
          const failure = await triageOffer(jobId, decision);
          if (failure) toast({ message: failure.error, tone: 'danger' });
        });
      }}
    />
  );
}
