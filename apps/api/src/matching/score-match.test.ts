import { type MasterProfile, masterProfileSchema, matchBreakdownSchema } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { requiredYears, scoreExperience, yearsOfExperience } from './experience.js';
import { scoreRole } from './role.js';
import { matchLabel, type ScorableOffer, scoreContract, scoreMatch } from './score-match.js';
import { compareSkills, skillsRatio } from './skills.js';

const TODAY = new Date('2026-12-25');

function job(title: string, startDate: string, endDate: string | null, id = 'exp-1') {
  const rest = { company: 'Acme', location: null, achievements: [], stack: [] };
  return { id, title, startDate, endDate, ...rest };
}

function profile({
  skills = [],
  experiences = [],
  criteria = {},
}: {
  skills?: string[];
  experiences?: MasterProfile['experiences'];
  criteria?: Partial<MasterProfile['searchCriteria']>;
} = {}): MasterProfile {
  return masterProfileSchema.parse({
    contact: { fullName: 'Test', email: 't@exemple.fr', phone: null, location: null, links: [] },
    experiences,
    projects: [],
    skills: skills.map((name, index) => ({ id: `skill-${String(index)}`, name })),
    education: [],
    languages: [],
    searchCriteria: {
      contractTypes: [],
      remoteModes: [],
      locations: [],
      excludedTitleKeywords: [],
      ...criteria,
    },
  });
}

const offer: ScorableOffer = {
  title: 'Développeur backend Node.js (H/F)',
  company: 'Oracle',
  location: 'Paris (75)',
  remoteMode: 'HYBRID',
  contractType: 'CDI',
  descriptionRaw:
    '<p style="min-height:1.5em">Node.js, TypeScript et Postgres.</p><p>3 ans d’expérience.</p>',
  stackTags: [],
};

const ideal = profile({
  skills: ['TypeScript', 'NodeJS', 'PostgreSQL'],
  experiences: [job('Développeuse', '2022-01', null)],
  criteria: {
    targetTitles: ['Développeur backend'],
    contractTypes: ['CDI'],
    remoteModes: ['HYBRID'],
    locations: ['Paris'],
  },
});

describe('scoreMatch', () => {
  it('donne 100 au profil idéal, avec un détail conforme au schéma', () => {
    const match = scoreMatch(ideal, offer, 0.6, TODAY);
    expect(match).toMatchObject({ totalScore: 100, label: 'EXCELLENT' });
    // « Oracle » est ici l'employeur, pas une technologie demandée.
    expect(match.breakdown.skills.missing).toEqual([]);
    expect(matchBreakdownSchema.parse(match)).toEqual(match);
  });

  it('ne tient compte ni du lieu ni du mode de travail', () => {
    const elsewhere = { ...offer, location: 'Berlin', remoteMode: 'ONSITE' } as const;
    expect(scoreMatch(ideal, elsewhere, 0.6, TODAY)).toEqual(scoreMatch(ideal, offer, 0.6, TODAY));
  });

  it('ne note pas un contrat ou un niveau non précisé et rapporte le total aux autres critères', () => {
    const unknown = { ...offer, contractType: 'UNKNOWN' } as const;
    const perfect = scoreMatch(ideal, unknown, 0.6, TODAY);
    expect(perfect).toMatchObject({ totalScore: 100, breakdown: { contract: { score: null } } });
    expect(matchBreakdownSchema.parse(perfect)).toEqual(perfect);
    // 55 + 0 + 15 sur 90.
    expect(scoreMatch(ideal, { ...unknown, title: 'Comptable' }, 0.6, TODAY).totalScore).toBe(78);
    // 55 + 0 sur 75 : ni contrat ni niveau.
    const bare = {
      ...unknown,
      title: 'Comptable',
      descriptionRaw: 'Node.js, TypeScript, Postgres',
    };
    const match = scoreMatch(ideal, bare, 0.6, TODAY);
    expect(match).toMatchObject({ totalScore: 73, breakdown: { experience: { score: null } } });
    expect(matchBreakdownSchema.parse(match)).toEqual(match);
    const excluded = profile({ criteria: { excludedTitleKeywords: ['backend'] } });
    expect(scoreContract(excluded, unknown).score).toBe(0);
  });

  it('reste dans les bornes sur une offre vide', () => {
    const vague = {
      ...offer,
      title: '?',
      location: null,
      remoteMode: 'UNKNOWN',
      contractType: 'UNKNOWN',
      descriptionRaw: '-',
    } as const;
    for (const candidate of [ideal, profile()]) {
      const match = scoreMatch(candidate, vague, null, TODAY);
      expect(matchBreakdownSchema.parse(match)).toEqual(match);
    }
  });

  it.each([
    [80, 'EXCELLENT'],
    [79, 'GOOD'],
    [60, 'GOOD'],
    [59, 'PARTIAL'],
    [40, 'PARTIAL'],
    [39, 'LOW'],
  ])('%i → %s', (score, label) => {
    expect(matchLabel(score)).toBe(label);
  });
});

describe('compétences', () => {
  it('réunit les écritures d’une même technologie et ne cherche que des mots entiers', () => {
    const known = profile({ skills: ['Java', 'C', 'C++', 'React / Next.js', 'Postgres'] });
    expect(compareSkills(known, 'JavaScript, C++, NextJS, PostgreSQL et Kafka')).toEqual({
      matched: ['C++', 'Postgres', 'Next.js'],
      missing: ['JavaScript', 'Kafka'],
    });
  });

  it('ne prend pas un mot courant pour une compétence manquante', () => {
    expect(compareSkills(profile(), 'Go-to-market, Spring 2026').missing).toEqual([]);
  });

  it('ne compte pas deux fois un nom contenu dans un autre', () => {
    expect(compareSkills(profile(), 'React Native, SQL Server').missing).toEqual([
      'React Native',
      'SQL Server',
    ]);
  });

  it('reste prudent quand l’offre cite peu de technologies, ou aucune', () => {
    expect(skillsRatio(0, 0, null)).toBeCloseTo(0.2);
    expect(skillsRatio(1, 0, null)).toBeCloseTo(1.4 / 3);
    expect(skillsRatio(3, 1, null)).toBe(0.75);
  });

  it('suit la similarité sémantique, bornée entre 0 et 1', () => {
    expect(skillsRatio(3, 0, 0.9)).toBe(1);
    expect(skillsRatio(3, 0, -0.1)).toBeCloseTo(0.7);
    expect(skillsRatio(0, 0, 0.4)).toBeCloseTo(0.29);
  });
});

describe('rôle', () => {
  const target = (...targetTitles: string[]) => profile({ criteria: { targetTitles } });

  it.each([
    ['Développeur full-stack', 'Senior Fullstack Engineer (m/w/d)', 20],
    ['Développeur logiciel', 'Software Engineer', 20],
    ['Développeur backend', 'Ingénieure back-end', 20],
    ['Développeur backend', 'Backend Architect', 10],
    ['Développeur backend', 'Sales Engineer', 0],
    ['Data engineer', 'Ingénieur données', 20],
  ])('« %s » face à « %s » → %i', (wanted, title, score) => {
    expect(scoreRole(target(wanted), title).score).toBe(score);
  });

  it('retient l’intitulé visé le plus proche, sinon les postes occupés', () => {
    const many = scoreRole(target('Comptable', 'Data engineer'), 'Data Engineer');
    expect(many.reason).toContain('« Data engineer »');
    const past = profile({ experiences: [job('Comptable', '2020', '2022')] });
    expect(scoreRole(past, 'Comptable').reason).toContain('votre poste');
    expect(scoreRole(profile(), 'Comptable').score).toBe(10);
  });
});

describe('expérience', () => {
  it.each([
    ['Minimum 5 ans d’expérience sur un poste similaire', 5],
    ['5+ years of hands-on experience', 5],
    ['1 à 2 ans d’expérience', 1],
    ['3-5 years of work experience', 3],
    ['Expérience de 4 ans minimum', 4],
    ['5–8 Jahre Berufserfahrung', 5],
    ['En 5 ans d’existence, nous sommes parvenus à grandir', null],
    ['Forts de 25 ans d’expérience, nous recrutons. 3 ans d’expérience exigés', 3],
    ['Candidature conservée 2 ans', null],
  ])('« %s » → %s', (text, years) => {
    expect(requiredYears({ title: 'Dev', contractType: 'CDI' }, text)).toBe(years);
  });

  it('ne bloque pas le worker sur une offre piégée', () => {
    const offer = { title: 'Dev', contractType: 'CDI' } as const;
    expect(requiredYears(offer, `5${' '.repeat(5_000)}x`)).toBeNull();
    expect(requiredYears(offer, 'a'.repeat(200_000))).toBeNull();
  });

  it('se rabat sur l’intitulé, et ne demande rien pour un stage', () => {
    expect(requiredYears({ title: 'Senior Dev', contractType: 'CDI' }, '')).toBe(5);
    expect(requiredYears({ title: 'Senior Dev', contractType: 'INTERNSHIP' }, '')).toBe(0);
  });

  it('ne compte qu’une fois deux postes simultanés', () => {
    const experiences = [
      job('A', '2020-01', '2021-12'),
      job('B', '2021-01', '2022-12', 'exp-2'),
      job('C', '2025-12', null, 'exp-3'),
    ];
    expect(yearsOfExperience(profile({ experiences }), TODAY)).toBe(4);
  });

  it('note le manque au prorata et signale un poste trop junior', () => {
    const since = (year: string) => profile({ experiences: [job('Dev', year, null)] });
    const dev = { title: 'Dev', contractType: 'CDI' } as const;
    expect(scoreExperience(since('2024-12'), dev, '4 ans d’expérience', TODAY).score).toBe(8);
    expect(scoreExperience(since('2016-01'), dev, '1 an d’expérience', TODAY).score).toBe(9);
    expect(scoreExperience(since('2016-01'), dev, '', TODAY).score).toBeNull();
  });
});

describe('contrat', () => {
  it.each([
    [{}, 10],
    [{ contractTypes: ['CDI'] }, 10],
    [{ contractTypes: ['FREELANCE'] }, 0],
    [{ contractTypes: ['CDI'], excludedTitleKeywords: ['backend'] }, 0],
  ] as [Partial<MasterProfile['searchCriteria']>, number][])(
    'contrat : %o → %i',
    (criteria, score) => {
      expect(scoreContract(profile({ criteria }), offer).score).toBe(score);
    },
  );
});
