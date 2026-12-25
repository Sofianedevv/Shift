import type { MasterProfile } from '@shift/shared';
import { namedSkills } from '../facts/facts.js';
import { TECHNOLOGIES, type Term, termFor } from '../facts/lexicon.js';
import { fold, mentions } from '../facts/terms.js';

/** Noms qui sont aussi des mots courants (« go-to-market », « spring 2026 ») : ils ne créent jamais de manque. */
const AMBIGUOUS = new Set(['C', 'R', 'Go', 'Swift', 'Spring', 'Agile']);

/** Compétences que demande une offre, acquises ou non ; chacune n'est comptée que sous un seul nom. */
export function compareSkills(
  profile: MasterProfile,
  offerText: string,
): { matched: string[]; missing: string[] } {
  const known = namedSkills(profile);
  const folded = fold(offerText);
  // `includes` écarte vite l'essentiel : une collecte compare des milliers d'offres.
  const isAsked = (term: Term) =>
    term.some((alias) => folded.includes(fold(alias)) && mentions(offerText, alias));

  const matched = new Map<string, string>();
  for (const skill of known) {
    const term = termFor(skill);
    if (isAsked(term)) matched.set(fold(term[0] ?? skill), skill);
  }
  const missing: string[] = [];
  for (const term of TECHNOLOGIES) {
    const [name = ''] = term;
    if (matched.has(fold(name)) || !isAsked(term)) continue;
    // « React / Next.js » saisi comme une seule compétence couvre les deux.
    if (known.some((skill) => term.some((alias) => mentions(skill, alias)))) {
      matched.set(fold(name), name);
    } else if (!AMBIGUOUS.has(name)) missing.push(name);
  }
  return {
    matched: [...matched.values()],
    // « React Native » cite déjà « React » : ce n'est qu'une exigence.
    missing: missing.filter(
      (name) => !missing.some((other) => other !== name && mentions(other, name)),
    ),
  };
}

/** Sous trois technologies citées, celles qui manquent comptent comme acquises à 20 % seulement. */
const RELIABLE_COUNT = 3;
const DOUBTFUL_RATIO = 0.2;

/**
 * Part des compétences acquises, de 0 à 1. La similarité sémantique, si elle est connue, compte
 * pour 30 % : seule, elle rapprocherait un CV de toute offre écrite dans la même langue.
 */
export function skillsRatio(matched: number, missing: number, similarity: number | null): number {
  const asked = matched + missing;
  const doubt = Math.max(0, RELIABLE_COUNT - asked);
  const coverage = (matched + doubt * DOUBTFUL_RATIO) / (asked + doubt);
  return similarity === null ? coverage : 0.7 * coverage + 0.3 * normalizeSimilarity(similarity);
}

/** `text-embedding-3-small` place une offre et un CV entre 0,2 (sans rapport) et 0,6 (très proches). */
function normalizeSimilarity(similarity: number): number {
  return Math.min(1, Math.max(0, (similarity - 0.2) / 0.4));
}
