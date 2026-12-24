import type { MasterProfile, OfferContent } from '@shift/shared';
import { fold, mentions } from '../facts/terms.js';
import { detectLanguage } from './detect-language.js';

export type PrefilterOffer = Pick<
  OfferContent,
  'title' | 'location' | 'remoteMode' | 'contractType' | 'descriptionRaw' | 'stackTags'
>;

export type PrefilterResult = {
  passed: boolean;
  justification: string;
  matchedSkills: string[];
  gaps: string[];
};

/**
 * N'écarte une offre que sur un critère explicite et une information connue : une donnée absente
 * de l'offre ne suffit pas à la perdre.
 */
export function prefilter(profile: MasterProfile, offer: PrefilterOffer): PrefilterResult {
  const { contractTypes, remoteModes, locations, languages, excludedTitleKeywords } =
    profile.searchCriteria;
  const { contractType, remoteMode, location } = offer;
  const refusals: string[] = [];

  if (contractTypes.length && contractType !== 'UNKNOWN' && !contractTypes.includes(contractType)) {
    refusals.push(`contrat ${contractType} non recherché`);
  }
  if (remoteModes.length && remoteMode !== 'UNKNOWN' && !remoteModes.includes(remoteMode)) {
    refusals.push(`mode de travail ${remoteMode} non recherché`);
  }
  if (
    locations.length &&
    location !== null &&
    remoteMode !== 'REMOTE' &&
    !locations.some((wanted) => mentions(location, wanted))
  ) {
    refusals.push(`lieu « ${location} » non recherché`);
  }
  const language = detectLanguage(offer.descriptionRaw);
  if (languages.length && language !== null && !languages.includes(language)) {
    refusals.push(`offre rédigée en « ${language} »`);
  }
  const excluded = excludedTitleKeywords.filter((keyword) => mentions(offer.title, keyword));
  if (excluded.length) refusals.push(`intitulé exclu : ${excluded.join(', ')}`);

  const known = [
    ...new Set([
      ...profile.skills.map((skill) => skill.name),
      ...profile.experiences.flatMap((experience) => experience.stack),
      ...profile.projects.flatMap((project) => project.stack),
    ]),
  ];
  const knownFolded = new Set(known.map(fold));
  const gaps = offer.stackTags.filter((tag) => !knownFolded.has(fold(tag)));

  const offerText = [offer.title, offer.descriptionRaw, ...offer.stackTags].join('\n');
  const shared = known.filter((skill) => mentions(offerText, skill));
  if (refusals.length) {
    return {
      passed: false,
      justification: `Écartée : ${refusals.join(' ; ')}.`,
      matchedSkills: shared,
      gaps,
    };
  }
  return {
    passed: true,
    justification: shared.length
      ? `Critères respectés ; compétences communes : ${shared.join(', ')}.`
      : 'Critères respectés ; aucune compétence commune repérée.',
    matchedSkills: shared,
    gaps,
  };
}
