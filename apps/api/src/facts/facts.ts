import { formatPeriod, type MasterProfile } from '@shift/shared';

/** Noms des compétences et technologies du profil, sans doublon. */
export function namedSkills(profile: MasterProfile): string[] {
  return [
    ...new Set([
      ...profile.skills.map((skill) => skill.name),
      ...profile.experiences.flatMap((experience) => experience.stack),
      ...profile.projects.flatMap((project) => project.stack),
    ]),
  ];
}

function withStack(text: string, stack: string[]): string {
  return stack.length ? `${text}. Technologies : ${stack.join(', ')}` : text;
}

export function metricTexts(
  metrics: MasterProfile['experiences'][number]['achievements'][number]['metrics'],
): string[] {
  return metrics.map(({ label, value, unit }) =>
    `${label} : ${String(value)} ${unit ?? ''}`.trimEnd(),
  );
}

/**
 * Faits citables du profil : identifiant de source → texte. Le modèle et le contrôle lisent ce
 * même texte. Les coordonnées et les critères de recherche n'en font pas partie.
 */
export function buildFacts(profile: MasterProfile): Map<string, string> {
  const facts = new Map<string, string>();
  const addAchievements = (
    ownerId: string,
    achievements: MasterProfile['experiences'][number]['achievements'],
  ) => {
    for (const { id, text, metrics } of achievements) {
      facts.set(`${ownerId}.${id}`, [text, ...metricTexts(metrics)].join(' | '));
    }
  };

  for (const {
    id,
    title,
    company,
    location,
    stack,
    achievements,
    ...period
  } of profile.experiences) {
    const place = location === null ? company : `${company} (${location})`;
    facts.set(id, withStack(`${title}, ${place}, ${formatPeriod(period)}`, stack));
    addAchievements(id, achievements);
  }
  for (const { id, name, description, stack, achievements } of profile.projects) {
    facts.set(id, withStack(`${name} : ${description}`, stack));
    addAchievements(id, achievements);
  }
  for (const { id, name } of profile.skills) facts.set(id, name);
  for (const { id, degree, school, ...period } of profile.education) {
    facts.set(id, `${degree}, ${school}, ${formatPeriod(period)}`);
  }
  for (const { id, name, level } of profile.languages) {
    facts.set(id, `${name}, ${level === 'NATIVE' ? 'langue maternelle' : `niveau ${level}`}`);
  }
  return facts;
}
