'use client';

import { type JobDetail, jobDetailSchema } from '@shift/shared';
import { useEffect, useState } from 'react';

export type OfferText = JobDetail['paragraphs'] | { error: string };

/** Laisse défiler la liste, flèche enfoncée, sans une requête par offre. */
const PAUSE_MS = 80;

async function readText(id: string, signal: AbortSignal): Promise<OfferText> {
  try {
    const response = await fetch(`/jobs/${id}/paragraphs`, { signal });
    const body: unknown = await response.json();
    const paragraphs = jobDetailSchema.shape.paragraphs.safeParse(body);
    if (response.ok && paragraphs.success) return paragraphs.data;
    return { error: `Le texte de l’offre n’a pas pu être lu (${String(response.status)}).` };
  } catch {
    return { error: 'Le texte de l’offre n’a pas pu être lu. Vérifiez que Shift tourne encore.' };
  }
}

/** Texte de l'offre affichée ; `undefined` pendant sa lecture. Une offre déjà lue revient aussitôt. */
export function useOfferText(id: string | undefined): [OfferText | undefined, () => void] {
  const [texts, setTexts] = useState<ReadonlyMap<string, OfferText>>(new Map());
  const text = id === undefined ? undefined : texts.get(id);
  const missing = text === undefined;

  useEffect(() => {
    if (id === undefined || !missing) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void readText(id, controller.signal).then((result) => {
        if (!controller.signal.aborted) setTexts((known) => new Map(known).set(id, result));
      });
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, missing]);

  return [
    text,
    () => {
      setTexts((known) => new Map([...known].filter(([key]) => key !== id)));
    },
  ];
}
