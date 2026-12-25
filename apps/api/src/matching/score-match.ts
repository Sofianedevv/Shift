import type { MasterProfile, MatchBreakdown, MatchLabel, OfferContent } from '@shift/shared';
import { snapshotOffer } from '../applications/offer-snapshot.js';
import { scoreExperience } from './experience.js';
import { constraintRefusals } from './prefilter.js';
import { scoreRole } from './role.js';
import { compareSkills, skillsRatio } from './skills.js';

export type ScorableOffer = Pick<
  OfferContent,
  'title' | 'company' | 'location' | 'remoteMode' | 'contractType' | 'descriptionRaw' | 'stackTags'
>;

/**
 * Score sur 100, sans appel externe : les mêmes entrées donnent toujours le même résultat.
 * Un niveau absent de l'offre vaut environ la moitié des points ; un contrat absent n'est pas noté, et le
 * total se rapporte aux autres critères. Le lieu et le mode de travail servent seulement à filtrer
 * (`prefilter`).
 */
export function scoreMatch(
  profile: MasterProfile,
  offer: ScorableOffer,
  similarity: number | null,
  today: Date,
): MatchBreakdown {
  // Sans le premier paragraphe, qui cite l'entreprise : « Oracle » n'y est pas une compétence.
  const body = snapshotOffer(offer).paragraphs.slice(1);
  const text = [offer.title, ...offer.stackTags, ...body.map((part) => part.text)].join('\n');

  const { matched, missing } = compareSkills(profile, text);
  const breakdown = {
    skills: {
      score: Math.round(55 * skillsRatio(matched.length, missing.length, similarity)),
      max: 55,
      matched,
      missing,
    },
    role: scoreRole(profile, offer.title),
    experience: scoreExperience(profile, offer, text, today),
    contract: scoreContract(profile, offer),
  } as const;
  let points = 0;
  let available = 0;
  for (const { score, max } of Object.values(breakdown)) {
    if (score === null) continue;
    points += score;
    available += max;
  }
  const totalScore = Math.round((100 * points) / available);
  return { totalScore, label: matchLabel(totalScore), breakdown };
}

export function matchLabel(score: number): MatchLabel {
  if (score >= 80) return 'EXCELLENT';
  if (score >= 60) return 'GOOD';
  return score >= 40 ? 'PARTIAL' : 'LOW';
}

/** Une contrainte éliminatoire (langue, intitulé exclu) annule le critère. */
export function scoreContract(profile: MasterProfile, offer: ScorableOffer) {
  const max = 10;
  const refusals = constraintRefusals(profile, offer);
  if (refusals.length) {
    return { score: 0, max, reason: `Éliminatoire : ${refusals.join(' ; ')}` } as const;
  }
  if (offer.contractType === 'UNKNOWN') {
    return { score: null, max, reason: 'Contrat non précisé, à vérifier' } as const;
  }
  const { contractTypes } = profile.searchCriteria;
  if (contractTypes.length === 0) {
    return { score: max, max, reason: 'Aucun contrat imposé' } as const;
  }
  return contractTypes.includes(offer.contractType)
    ? ({ score: max, max, reason: 'Contrat recherché' } as const)
    : ({ score: 0, max, reason: 'Contrat non recherché' } as const);
}
