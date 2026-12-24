import type { MasterProfile } from '@shift/shared';
import { MONTHS } from './lexicon.js';

type Period = { startDate: string; endDate: string | null };

/** `2023-01` → `janvier 2023`. */
function formatMonth(month: string): string {
  const [year = '', number = ''] = month.split('-');
  return `${MONTHS[Number(number) - 1] ?? ''} ${year}`;
}

export function formatPeriod({ startDate, endDate }: Period): string {
  return `${formatMonth(startDate)} – ${endDate === null ? 'aujourd’hui' : formatMonth(endDate)}`;
}

function withStack(text: string, stack: string[]): string {
  return stack.length ? `${text}. Technologies : ${stack.join(', ')}` : text;
}

/**
 * Faits citables du CV maître : identifiant de source → texte. Le modèle et le contrôle lisent ce
 * même texte. Les coordonnées et les critères de recherche n'en font pas partie.
 */
export function buildFacts(profile: MasterProfile): Map<string, string> {
  const facts = new Map<string, string>();
  const addAchievements = (
    ownerId: string,
    achievements: MasterProfile['experiences'][number]['achievements'],
  ) => {
    for (const { id, text, metrics } of achievements) {
      const figures = metrics.map(
        ({ label, value, unit }) => `${label} : ${String(Math.abs(value))} ${unit ?? ''}`,
      );
      facts.set(`${ownerId}.${id}`, [text, ...figures].join(' | '));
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
