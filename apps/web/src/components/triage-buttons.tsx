'use client';

import type { TriageDecision } from '@shift/shared';
import { startTransition, useOptimistic } from 'react';
import { triageOffer } from '../lib/actions';
import { useToast } from './ui/toast';

const DECISIONS = [
  { decision: 'KEPT', label: 'Ajouter aux favoris', chosen: 'Dans mes favoris', key: 's' },
  { decision: 'APPLIED', label: 'J’ai postulé', chosen: 'J’ai postulé', key: undefined },
] as const;

export type Decision = (typeof DECISIONS)[number]['decision'];

/** Cliquer sur le choix enfoncé l'annule ; une candidature déclarée par erreur revient dans les favoris. */
export function TriageButtons({
  triage,
  onDecide,
}: {
  triage: TriageDecision | null;
  onDecide: (decision: Decision | null) => void;
}) {
  return (
    // Sur petit écran, une ligne à elles seules sous l'action principale et le lien de l'offre.
    <div
      role="group"
      aria-label="Trier cette offre"
      className="order-last flex basis-full gap-2 lg:order-none lg:basis-auto"
    >
      {DECISIONS.map(({ decision, label, chosen, key }) => (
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
          {triage === decision ? chosen : label}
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
