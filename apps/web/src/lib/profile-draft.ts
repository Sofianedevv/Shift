import type { MasterProfile } from '@shift/shared';

export type Experience = MasterProfile['experiences'][number];
export type Project = MasterProfile['projects'][number];
export type Achievement = Experience['achievements'][number];

export function emptyProfile(email: string): MasterProfile {
  return {
    contact: { fullName: '', email, phone: null, location: null, links: [] },
    experiences: [],
    projects: [],
    skills: [],
    education: [],
    languages: [],
    searchCriteria: {
      contractTypes: [],
      remoteModes: [],
      locations: [],
      languages: [],
      excludedTitleKeywords: [],
    },
  };
}

/** Premier identifiant libre : `exp-1`, `exp-2`… */
export function nextId(prefix: string, taken: { id: string }[]): string {
  const ids = new Set(taken.map(({ id }) => id));
  let number = 1;
  while (ids.has(`${prefix}-${String(number)}`)) number += 1;
  return `${prefix}-${String(number)}`;
}

/** Tous les faits partagent un même espace d'identifiants (ADR-003). */
export function factsOf(profile: MasterProfile): { id: string }[] {
  const { experiences, projects, skills, education, languages } = profile;
  return [...experiences, ...projects, ...skills, ...education, ...languages];
}

/** Une compétence dont le nom n'a pas changé garde son identifiant. */
export function renameSkills(profile: MasterProfile, names: string[]): MasterProfile['skills'] {
  const skills: MasterProfile['skills'] = [];
  for (const name of new Set(names)) {
    const known = profile.skills.find((skill) => skill.name === name);
    const id = known?.id ?? nextId('skill', [...factsOf(profile), ...skills]);
    skills.push({ id, name });
  }
  return skills;
}
