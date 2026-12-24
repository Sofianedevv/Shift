'use client';

import { useActionState } from 'react';
import { syncOffers } from '../lib/actions';
import { describeSync, STATUS_FILTER_LABELS } from '../lib/labels';

/** Bouton d'une barre `flex-wrap` ; le bilan occupe toute la ligne suivante. */
export function SyncOffers() {
  const [state, submit, pending] = useActionState(syncOffers, null);
  const failures = state && 'errorsBySource' in state ? Object.entries(state.errorsBySource) : [];
  return (
    <>
      <form action={submit}>
        <button type="submit" disabled={pending} className="button">
          {pending ? 'Actualisation…' : 'Actualiser les offres'}
        </button>
      </form>
      <div role="status" className="order-last basis-full text-sm empty:hidden">
        {pending && (
          <p className="panel text-soft px-4 py-3">
            Interrogation des sources, jusqu’à une minute et demie
          </p>
        )}
        {!pending && state && (
          <div className="panel px-4 py-3">
            {'error' in state ? (
              <p className="text-danger">{state.error}</p>
            ) : (
              <>
                <p className="font-medium">{describeSync(state)}</p>
                {state.inserted > 0 && (
                  <p className="text-soft mt-1">
                    Celles que vos critères excluent se trouvent sous le statut «{' '}
                    {STATUS_FILTER_LABELS.DISCARDED} ».
                  </p>
                )}
                {failures.length > 0 && (
                  <ul className="text-danger mt-2 grid gap-1">
                    {failures.map(([source, reason]) => (
                      <li key={source}>
                        {source} : {reason}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
