import type { OfferContent } from '@shift/shared';

/** `externalId` est l'identifiant de l'offre chez sa source, s'il existe. */
export type SourcedOffer = OfferContent & { externalId: string | null };

export type FetchedOffers = { offers: SourcedOffer[]; rejectedCount: number };

export interface JobSourceAdapter {
  fetchOffers(): Promise<FetchedOffers>;
}
