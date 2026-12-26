import type { MasterProfile, OfferContent } from '@shift/shared';
import { fold } from '../facts/terms.js';

// Jamais deux `\s*` de suite, ni de mot sans limite : une offre piégée bloquerait le worker des heures.
const YEARS =
  '(\\d{1,2})\\s*(?:\\+\\s*)?(?:(?:-|–|a|to|ou|or|bis)\\s*\\d{1,2}\\s*)?(?:\\+\\s*)?(?:ans?|annees?|years?|yrs?|jahren?)\\b';
const EXPERIENCE = '(?:experience|\\p{L}{0,30}erfahrung)';
// Sans franchir une phrase ni une ligne : « 5 ans d'existence » n'est pas une exigence.
const REQUIRED = new RegExp(
  `${YEARS}[^.;\\n]{0,40}?${EXPERIENCE}|${EXPERIENCE}[^.;\\n\\d]{0,40}${YEARS}`,
  'gu',
);
/** Au-delà, le nombre décrit l'ancienneté de l'entreprise. */
const MAX_REQUIRED = 15;

const TITLE_LEVELS: [RegExp, number][] = [
  [/\b(stage|stagiaire|intern|internship|alternance|alternante?|apprentie?|praktikum)\b/, 0],
  [/\b(junior|jr|debutante?|graduate)\b/, 1],
  [/\b(confirmee?|intermediate)\b/, 3],
  [/\b(senior|sr|experimentee?)\b/, 5],
  [/\b(lead|staff|principal|head|director|directeur|directrice)\b/, 7],
];

/** Années demandées : celles du texte, sinon le niveau que suggère l'intitulé, sinon `null`. */
export function requiredYears(
  { title, contractType }: Pick<OfferContent, 'title' | 'contractType'>,
  offerText: string,
): number | null {
  if (contractType === 'INTERNSHIP' || contractType === 'APPRENTICESHIP') return 0;
  for (const [, before, after] of fold(offerText).matchAll(REQUIRED)) {
    const years = Number(before ?? after);
    if (years <= MAX_REQUIRED) return years;
  }
  return TITLE_LEVELS.find(([pattern]) => pattern.test(fold(title)))?.[1] ?? null;
}

/** Années couvertes par les expériences ; deux postes simultanés ne comptent qu'une fois. */
export function yearsOfExperience({ experiences }: MasterProfile, today: Date): number {
  // Une date sans mois compte depuis janvier : la durée est sous-estimée plutôt que supposée.
  const monthIndex = (date: string) => {
    const [year = 0, month = 1] = date.split('-').map(Number);
    return year * 12 + month - 1;
  };
  const now = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const periods = experiences
    .map(({ startDate, endDate }) => ({
      start: monthIndex(startDate),
      end: Math.min(
        now,
        endDate === null ? now : monthIndex(endDate) + (endDate.length > 4 ? 1 : 0),
      ),
    }))
    .sort((a, b) => a.start - b.start);
  let months = 0;
  let covered = 0;
  for (const { start, end } of periods) {
    months += Math.max(0, end - Math.max(start, covered));
    covered = Math.max(covered, end);
  }
  return Math.floor(months / 12);
}

const inYears = (count: number) => `${String(count)} an${count > 1 ? 's' : ''}`;

export function scoreExperience(
  profile: MasterProfile,
  offer: Pick<OfferContent, 'title' | 'contractType'>,
  offerText: string,
  today: Date,
) {
  const max = 15;
  const required = requiredYears(offer, offerText);
  const years = yearsOfExperience(profile, today);
  if (required === null) {
    return { score: null, max, reason: 'Niveau attendu non précisé' } as const;
  }
  const asked = required === 0 ? 'Débutant accepté' : `${inYears(required)} attendus`;
  const reason = `${asked}, ${inYears(years)} dans le profil`;
  if (years < required) {
    return { score: Math.round((max * years) / required), max, reason } as const;
  }
  if (required <= 2 && years >= required + 5) {
    return { score: 9, max, reason: `${reason} : poste plus junior que le profil` } as const;
  }
  return { score: max, max, reason } as const;
}
