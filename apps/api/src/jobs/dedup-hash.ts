import { createHash } from 'node:crypto';
import type { OfferContent } from '@shift/shared';

function normalize(text: string | null): string {
  return (text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

/**
 * Reconnaît une même offre publiée sur plusieurs sites, dont certains taisent le type de contrat. Sans entreprise connue, l'intitulé et le
 * lieu ne suffisent pas à identifier une offre : la description entre alors dans l'empreinte.
 */
export function dedupHash(
  offer: Pick<OfferContent, 'title' | 'company' | 'location' | 'descriptionRaw'>,
): string {
  const identity = [offer.company, offer.title, offer.location];
  if (normalize(offer.company) === '') identity.push(offer.descriptionRaw);
  return createHash('sha256')
    .update(JSON.stringify(identity.map(normalize)))
    .digest('hex');
}
