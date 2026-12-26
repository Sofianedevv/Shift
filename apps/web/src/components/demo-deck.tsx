'use client';

import { useState } from 'react';
import { useIsWide } from '../lib/browser';
import { DEMO_OFFERS } from '../lib/demo-offers';
import type { Job } from '../lib/filters';
import { AuthButton } from './auth-dialog';
import { MatchBreakdown } from './match-breakdown';
import { OfferDeck, type Swipe } from './offer-deck';
import { OfferTitle } from './offer-panel';
import { Sheet } from './ui/sheet';

/** La vraie pile de tri, sur des offres d'exemple : rien n'est enregistré. */
export function DemoDeck() {
  const isWide = useIsWide();
  const [sorted, setSorted] = useState<{ job: Job; decision: Swipe }[]>([]);
  const [opened, setOpened] = useState<Job | null>(null);
  const last = sorted.at(-1);
  const kept = sorted.filter(({ decision }) => decision === 'KEPT').length;
  return (
    <>
      <OfferDeck
        jobs={DEMO_OFFERS.slice(sorted.length)}
        paused={opened !== null}
        last={
          last
            ? {
                message: `${last.decision === 'KEPT' ? 'En favori' : 'Écartée'} : ${last.job.title}`,
                undo: () => {
                  setSorted(sorted.slice(0, -1));
                },
              }
            : null
        }
        empty={
          <div className="panel grid justify-items-start gap-3 rounded-2xl p-6">
            <h2 className="text-xl leading-7">
              {kept > 0
                ? `${String(kept)} ${kept > 1 ? 'favoris' : 'favori'}, prêt${kept > 1 ? 's' : ''} pour un CV adapté`
                : 'Rien à garder dans ces exemples'}
            </h2>
            <p className="text-soft">
              Avec votre compte, la pile contient de vraies offres, notées d’après votre CV.
            </p>
            <AuthButton mode="register" className="button button-primary mt-2">
              Trier de vraies offres
            </AuthButton>
          </div>
        }
        onOpen={setOpened}
        onSwipe={(job, decision) => {
          setSorted([...sorted, { job, decision }]);
        }}
      />
      <Sheet
        open={opened !== null}
        side={isWide ? 'center' : 'bottom'}
        label="Offre d’exemple"
        onClose={() => {
          setOpened(null);
        }}
      >
        {opened?.match && (
          <div className="grid gap-6 px-5 py-6 lg:px-8">
            <div>
              <OfferTitle job={opened} />
            </div>
            <MatchBreakdown match={opened.match} />
          </div>
        )}
      </Sheet>
    </>
  );
}
