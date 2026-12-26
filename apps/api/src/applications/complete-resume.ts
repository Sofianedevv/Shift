import type { MasterProfile, TailoredResume } from '@shift/shared';
import { metricTexts } from '../facts/facts.js';

type Claim = TailoredResume['summary'][number];
type Achievement = MasterProfile['experiences'][number]['achievements'][number];

/** Réalisations qu'aucune puce ne cite, avec les mots du profil. */
function uncited(ownerId: string, achievements: Achievement[], bullets: Claim[]): Claim[] {
  const cited = new Set(bullets.flatMap(({ sourceIds }) => sourceIds));
  return achievements.flatMap(({ id, text, metrics }) => {
    const sourceId = `${ownerId}.${id}`;
    if (cited.has(sourceId)) return [];
    const figures = metrics.length ? ` (${metricTexts(metrics).join(', ')})` : '';
    return { text: text + figures, sourceIds: [sourceId] };
  });
}

/**
 * Le modèle reformule et ordonne, il n'écarte rien (ADR-003) : ce qu'il a oublié du profil suit ce
 * qu'il a rédigé. Formation, langues et coordonnées viennent toujours du gabarit.
 */
export function completeResume(resume: TailoredResume, profile: MasterProfile): TailoredResume {
  const experiences = new Map(
    resume.experiences.map(({ experienceId, bullets }) => [experienceId, bullets]),
  );
  for (const { id, achievements } of profile.experiences) {
    const bullets = experiences.get(id) ?? [];
    experiences.set(id, [...bullets, ...uncited(id, achievements, bullets)]);
  }
  const projects = new Map(resume.projects.map(({ projectId, bullets }) => [projectId, bullets]));
  for (const { id, description, achievements } of profile.projects) {
    const bullets = projects.get(id) ?? [];
    const described = bullets.some(({ sourceIds }) => sourceIds.includes(id));
    projects.set(id, [
      ...(described ? [] : [{ text: description, sourceIds: [id] }]),
      ...bullets,
      ...uncited(id, achievements, bullets),
    ]);
  }
  return {
    summary: resume.summary,
    experiences: [...experiences].map(([experienceId, bullets]) => ({ experienceId, bullets })),
    projects: [...projects].map(([projectId, bullets]) => ({ projectId, bullets })),
    skillIds: [...new Set([...resume.skillIds, ...profile.skills.map(({ id }) => id)])],
  };
}
