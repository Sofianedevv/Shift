import {
  CONTRACT_LABELS,
  formatPeriod,
  type MasterProfile,
  masterProfileSchema,
  type MatchBreakdown,
  matchBreakdownSchema,
  type ResumeDraft,
} from '@shift/shared';

export type Experience = MasterProfile['experiences'][number];
export type Project = MasterProfile['projects'][number];
export type Achievement = Experience['achievements'][number];

export function emptyProfile(email: string, fullName = ''): MasterProfile {
  return {
    contact: { fullName, email, phone: null, location: null, links: [] },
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
      targetTitles: [],
      excludedTitleKeywords: [],
    },
  };
}

/** Ce qui manque à une recherche, prêt à afficher ; le télétravail seul dispense de ville. */
export function searchGaps({
  contractTypes,
  locations,
  remoteModes,
}: MasterProfile['searchCriteria']): string[] {
  const remoteOnly = remoteModes.length === 1 && remoteModes[0] === 'REMOTE';
  return [
    ...(contractTypes.length === 0 ? ['Choisissez au moins un contrat'] : []),
    ...(locations.length === 0 && !remoteOnly ? ['Indiquez au moins une ville'] : []),
  ];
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

/** Complète le profil avec un CV lu ; ce qui est déjà saisi n'est ni remplacé ni retiré. */
export function mergeResume(profile: MasterProfile, draft: ResumeDraft): MasterProfile {
  const { contact } = profile;
  const taken = factsOf(profile);
  /** Ajoute ce que le profil n'a pas ; deux éléments semblables du même CV sont gardés. */
  const append = <T extends object>(
    known: (T & { id: string })[],
    found: T[],
    prefix: string,
    keyOf: (item: T) => string,
  ): (T & { id: string })[] => {
    const keys = new Set(known.map((item) => keyOf(item).toLowerCase()));
    const added = found
      .filter((item) => !keys.has(keyOf(item).toLowerCase()))
      .map((item) => {
        const fact = { ...item, id: nextId(prefix, taken) };
        taken.push(fact);
        return fact;
      });
    return [...known, ...added];
  };
  const withAchievements = <T extends { achievements: string[] }>(item: T) => ({
    ...item,
    achievements: item.achievements.map((text, index): Achievement => ({
      id: `achievement-${String(index + 1)}`,
      text,
      metrics: [],
    })),
  });

  return {
    ...profile,
    contact: {
      fullName: contact.fullName || draft.contact.fullName,
      email: contact.email || draft.contact.email,
      phone: contact.phone ?? draft.contact.phone,
      location: contact.location ?? draft.contact.location,
      links: [...new Set([...contact.links, ...draft.contact.links])],
    },
    experiences: append<Omit<Experience, 'id'>>(
      profile.experiences,
      draft.experiences.map(withAchievements),
      'exp',
      ({ title, company }) => `${title}|${company}`,
    ),
    projects: append<Omit<Project, 'id'>>(
      profile.projects,
      draft.projects.map(withAchievements),
      'project',
      ({ name }) => name,
    ),
    skills: append(
      profile.skills,
      draft.skills.map((name) => ({ name })),
      'skill',
      ({ name }) => name,
    ),
    education: append<Omit<MasterProfile['education'][number], 'id'>>(
      profile.education,
      draft.education,
      'edu',
      ({ degree, school }) => `${degree}|${school}`,
    ),
    languages: append<Omit<MasterProfile['languages'][number], 'id'>>(
      profile.languages,
      draft.languages,
      'lang',
      ({ name }) => name,
    ),
  };
}

/** Vrai si aucun champ obligatoire ne manque à cet élément. */
export function isComplete(list: 'experiences' | 'projects' | 'education', item: unknown): boolean {
  return masterProfileSchema.shape[list].unwrap().safeParse(item).success;
}

/** Retire les éléments auxquels il manque un champ obligatoire. */
export function completeOnly(profile: MasterProfile): MasterProfile {
  return {
    ...profile,
    experiences: profile.experiences.filter((item) => isComplete('experiences', item)),
    projects: profile.projects.filter((item) => isComplete('projects', item)),
    education: profile.education.filter((item) => isComplete('education', item)),
  };
}

type ScoreInput = { criterion: keyof MatchBreakdown['breakdown']; max: number; items: string[] };

/** Ce que chaque critère du score lit dans le profil, et son poids ; une liste vide ne lui donne rien. */
export function scoreInputs(profile: MasterProfile): ScoreInput[] {
  const { experiences, projects, skills, searchCriteria } = completeOnly(profile);
  const { targetTitles, contractTypes } = searchCriteria;
  const weights = matchBreakdownSchema.shape.breakdown.shape;
  const technologies = [
    ...skills.map(({ name }) => name),
    ...[...experiences, ...projects].flatMap(({ stack }) => stack),
  ];
  const titles = targetTitles.length > 0 ? targetTitles : experiences.map(({ title }) => title);
  return [
    {
      criterion: 'skills',
      max: weights.skills.shape.max.value,
      items: [...new Set(technologies)],
    },
    { criterion: 'role', max: weights.role.shape.max.value, items: [...new Set(titles)] },
    {
      criterion: 'experience',
      max: weights.experience.shape.max.value,
      items: experiences.map((item) => `${item.company} (${formatPeriod(item)})`),
    },
    {
      criterion: 'contract',
      max: weights.contract.shape.max.value,
      items: contractTypes.map((type) => CONTRACT_LABELS[type]),
    },
  ];
}
