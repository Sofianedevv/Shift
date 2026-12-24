import type { MasterProfile, OfferContent } from '@shift/shared';

export type PrefilterOffer = Pick<
  OfferContent,
  'title' | 'location' | 'remoteMode' | 'contractType' | 'descriptionRaw' | 'stackTags'
>;

export type PrefilterResult = { passed: boolean; justification: string; gaps: string[] };

function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Cherche un mot entier : « Java » n'est ni dans « JavaScript », ni « C » dans « C++ ». */
function mentions(text: string, term: string): boolean {
  const escaped = fold(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}+#])`, 'u').test(fold(text));
}

/**
 * N'écarte une offre que sur un critère explicite et une information connue : une donnée absente
 * de l'offre ne suffit pas à la perdre.
 */
export function prefilter(profile: MasterProfile, offer: PrefilterOffer): PrefilterResult {
  const { contractTypes, remoteModes, locations, excludedTitleKeywords } = profile.searchCriteria;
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

  if (refusals.length) {
    return { passed: false, justification: `Écartée : ${refusals.join(' ; ')}.`, gaps };
  }
  const offerText = [offer.title, offer.descriptionRaw, ...offer.stackTags].join('\n');
  const shared = known.filter((skill) => mentions(offerText, skill));
  return {
    passed: true,
    justification: shared.length
      ? `Critères respectés ; compétences communes : ${shared.join(', ')}.`
      : 'Critères respectés ; aucune compétence commune repérée.',
    gaps,
  };
}
