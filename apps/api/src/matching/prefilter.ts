import {
  CONTRACT_LABELS,
  type MasterProfile,
  OFFER_LANGUAGE_LABELS,
  type OfferContent,
  REMOTE_LABELS,
} from '@shift/shared';
import { mentions } from '../facts/terms.js';
import { isLocatedIn } from '../jobs/places.js';
import { detectLanguage } from './detect-language.js';

export type PrefilterOffer = Pick<
  OfferContent,
  'title' | 'location' | 'remoteMode' | 'contractType' | 'descriptionRaw'
>;

export type PrefilterResult = { passed: boolean; justification: string };

/**
 * N'écarte une offre que sur un critère explicite et une information connue : une donnée absente
 * de l'offre ne suffit pas à la perdre.
 */
export function prefilter(profile: MasterProfile, offer: PrefilterOffer): PrefilterResult {
  const { contractTypes, remoteModes, locations } = profile.searchCriteria;
  const { contractType, remoteMode, location } = offer;
  const refusals: string[] = [];

  if (contractTypes.length && contractType !== 'UNKNOWN' && !contractTypes.includes(contractType)) {
    refusals.push(`contrat « ${CONTRACT_LABELS[contractType]} » non recherché`);
  }
  if (remoteModes.length && remoteMode !== 'UNKNOWN' && !remoteModes.includes(remoteMode)) {
    refusals.push(`mode de travail « ${REMOTE_LABELS[remoteMode]} » non recherché`);
  }
  if (
    locations.length &&
    location !== null &&
    remoteMode !== 'REMOTE' &&
    locations.every((wanted) => isLocatedIn(location, wanted) === false)
  ) {
    refusals.push(`lieu « ${location} » non recherché`);
  }
  refusals.push(...constraintRefusals(profile, offer));
  return refusals.length
    ? { passed: false, justification: `Écartée : ${refusals.join(' ; ')}.` }
    : { passed: true, justification: 'Critères de recherche respectés.' };
}

/** Contraintes hors contrat, mode et lieu : langue de l'annonce et mots exclus de l'intitulé. */
export function constraintRefusals(profile: MasterProfile, offer: PrefilterOffer): string[] {
  const { languages, excludedTitleKeywords } = profile.searchCriteria;
  const refusals: string[] = [];
  const language = detectLanguage(offer.descriptionRaw);
  if (languages.length && language !== null && !languages.includes(language)) {
    refusals.push(`offre rédigée en ${OFFER_LANGUAGE_LABELS[language].toLowerCase()}`);
  }
  const excluded = excludedTitleKeywords.filter((keyword) => mentions(offer.title, keyword));
  if (excluded.length) refusals.push(`intitulé exclu : ${excluded.join(', ')}`);
  return refusals;
}
