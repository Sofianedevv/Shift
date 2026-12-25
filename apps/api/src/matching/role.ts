import type { MasterProfile } from '@shift/shared';
import { fold } from '../facts/terms.js';

const IGNORED = new Set(
  (
    'de des du la le les et ou en au aux un une pour chez the of and for in at to der die das und ' +
    'euse trice rice ere se fh hf mwd ' +
    'junior jr senior sr lead confirme confirmee experimente experimentee principal staff ' +
    'stage stagiaire intern internship alternance alternant alternante cdi cdd freelance'
  ).split(' '),
);

const SYNONYMS: [RegExp, string][] = [
  [/\bfull[ -]?stack\b/g, 'fullstack'],
  [/\bback[ -]?end\b/g, 'backend'],
  [/\bfront[ -]?end\b/g, 'frontend'],
  [/\b(developpeuse|developer|dev|programmeur|programmeuse|entwickler(in)?)\b/g, 'developpeur'],
  [/\b(ingenieure|engineer|engineering)\b/g, 'ingenieur'],
  [/\b(donnees|daten)\b/g, 'data'],
  [/\blogiciels?\b/g, 'software'],
];

/** Dans ces métiers, « engineer » et « développeur » désignent le même poste. */
const SOFTWARE = /\b(software|backend|frontend|fullstack|web|mobile)\b/;

function titleWords(title: string): Set<string> {
  let text = SYNONYMS.reduce(
    (current, [pattern, word]) => current.replace(pattern, word),
    fold(title),
  );
  if (SOFTWARE.test(text)) {
    text = text.replace(/\bingenieur\b/g, 'developpeur').replace(/\bsoftware\b/g, ' ');
  }
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}+#]*(?:\.[\p{L}\p{N}]+)?/gu) ?? [];
  return new Set(words.filter((word) => word.length > 1 && !IGNORED.has(word)));
}

/** Part des mots de l'intitulé visé que reprend celui de l'offre ; le plus proche l'emporte. */
export function scoreRole(profile: MasterProfile, offerTitle: string) {
  const max = 20;
  const { targetTitles } = profile.searchCriteria;
  const targets = targetTitles.length ? targetTitles : profile.experiences.map((job) => job.title);
  const offered = titleWords(offerTitle);
  let best = { title: '', ratio: -1 };
  for (const title of targets) {
    const words = [...titleWords(title)];
    if (words.length === 0) continue;
    const ratio = words.filter((word) => offered.has(word)).length / words.length;
    if (ratio > best.ratio) best = { title, ratio };
  }
  if (best.ratio < 0) {
    return { score: max / 2, max, reason: 'Aucun intitulé visé dans le CV maître' } as const;
  }
  const origin = targetTitles.length ? 'l’intitulé visé' : 'votre poste';
  const reason =
    best.ratio === 1
      ? `Correspond à ${origin} « ${best.title} »`
      : best.ratio > 0
        ? `Proche en partie de ${origin} « ${best.title} »`
        : targetTitles.length
          ? 'Éloigné des intitulés visés'
          : 'Éloigné des postes du CV maître';
  return { score: Math.round(max * best.ratio), max, reason } as const;
}
