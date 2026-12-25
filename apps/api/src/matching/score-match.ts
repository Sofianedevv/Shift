import type { MasterProfile, MatchBreakdown, MatchLabel, OfferContent } from '@shift/shared';
import { snapshotOffer } from '../applications/offer-snapshot.js';
import { mentions } from '../facts/terms.js';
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
 * Un niveau, un lieu ou un contrat absent de l'offre vaut environ la moitié des points.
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
      score: Math.round(45 * skillsRatio(matched.length, missing.length, similarity)),
      max: 45,
      matched,
      missing,
    },
    role: scoreRole(profile, offer.title),
    experience: scoreExperience(profile, offer, text, today),
    location: scoreLocation(profile, offer),
    contract: scoreContract(profile, offer),
  } as const;
  const totalScore = Object.values(breakdown).reduce((sum, { score }) => sum + score, 0);
  return { totalScore, label: matchLabel(totalScore), breakdown };
}

export function matchLabel(score: number): MatchLabel {
  if (score >= 80) return 'EXCELLENT';
  if (score >= 60) return 'GOOD';
  return score >= 40 ? 'PARTIAL' : 'LOW';
}

/** Cinq points pour le mode de travail, cinq pour le lieu. */
export function scoreLocation(profile: MasterProfile, offer: ScorableOffer) {
  const { remoteModes, locations } = profile.searchCriteria;
  const { remoteMode, location } = offer;

  let mode: [number, string];
  if (remoteModes.length === 0) mode = [5, 'aucun mode de travail imposé'];
  else if (remoteMode === 'UNKNOWN') mode = [2, 'mode de travail non précisé'];
  else if (remoteModes.includes(remoteMode)) mode = [5, 'mode de travail recherché'];
  else mode = [0, 'mode de travail non recherché'];

  let place: [number, string];
  if (remoteMode === 'REMOTE') place = [5, 'à distance'];
  else if (locations.length === 0) place = [5, 'aucun lieu imposé'];
  else if (location === null) place = [3, 'lieu non précisé'];
  else {
    const wanted = locations.find((name) => mentions(location, name));
    place = wanted === undefined ? [0, 'lieu non recherché'] : [5, `lieu recherché (${wanted})`];
  }

  const reason = `${place[1]}, ${mode[1]}`;
  return {
    score: mode[0] + place[0],
    max: 10,
    reason: reason.charAt(0).toUpperCase() + reason.slice(1),
  } as const;
}

/** Une contrainte éliminatoire (langue, intitulé exclu) annule le critère. */
export function scoreContract(profile: MasterProfile, offer: ScorableOffer) {
  const max = 10;
  const refusals = constraintRefusals(profile, offer);
  if (refusals.length) {
    return { score: 0, max, reason: `Éliminatoire : ${refusals.join(' ; ')}` } as const;
  }
  const { contractTypes } = profile.searchCriteria;
  if (contractTypes.length === 0) {
    return { score: max, max, reason: 'Aucun contrat imposé' } as const;
  }
  if (offer.contractType === 'UNKNOWN') {
    return { score: 5, max, reason: 'Contrat non précisé' } as const;
  }
  return contractTypes.includes(offer.contractType)
    ? ({ score: max, max, reason: 'Contrat recherché' } as const)
    : ({ score: 0, max, reason: 'Contrat non recherché' } as const);
}
