import { masterProfileSchema } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { letterText, stageOf } from './application';
import { parseFilters, toQuery } from './filters';
import { describeSync } from './labels';
import {
  completeOnly,
  emptyProfile,
  mergeResume,
  nextId,
  renameSkills,
  searchGaps,
} from './profile-draft';
import { describeIssue, fieldErrors } from './validation';

describe('parseFilters', () => {
  it('ignore les champs vides et les paramètres étrangers', () => {
    expect(parseFilters({ status: '', minScore: '70', stack: ' React ', import: 'x' })).toEqual({
      minScore: 70,
      stack: 'React',
      page: 1,
    });
  });

  it('ne filtre pas quand l’adresse est invalide', () => {
    expect(parseFilters({ status: 'INCONNU' })).toEqual({ page: 1 });
  });

  it('se relit après écriture', () => {
    const filter = { status: 'SENT', minScore: 0, page: 2 } as const;
    expect(parseFilters(toQuery(filter))).toEqual(filter);
  });
});

it.each([
  [42, 60, '42 nouvelles offres ajoutées'],
  [1, 1, '1 nouvelle offre ajoutée'],
  [0, 60, 'Aucune nouvelle offre : celles des sources sont déjà connues'],
  [0, 0, 'Aucune offre reçue'],
])('annonce %i ajouts sur %i offres lues', (inserted, fetched, expected) => {
  expect(describeSync({ fetched, inserted, skippedDuplicates: 0, errorsBySource: {} })).toBe(
    expected,
  );
});

describe('stageOf', () => {
  const pdf = { status: 'PENDING', failureReason: null, fileName: null, pageCount: null } as const;
  const revision = {
    id: 'rev',
    status: 'PENDING',
    failureReason: null,
    verdict: null,
    resumeMode: 'OPTIMIZED',
    content: null,
    issues: [],
    sources: {},
    headings: {},
    pdf: null,
  } as const;
  const accepted = { ...revision, status: 'SUCCEEDED', verdict: 'ACCEPTED' } as const;

  it.each([
    ['en file', revision, { kind: 'working', label: 'En file d’attente' }],
    [
      'échec',
      { ...revision, status: 'FAILED', failureReason: 'Panne.' },
      { kind: 'failed', reason: 'Panne.' },
    ],
    ['refusé', { ...accepted, verdict: 'REJECTED' }, { kind: 'rejected' }],
    ['PDF en cours', { ...accepted, pdf }, { kind: 'working', label: 'Mise en page du PDF' }],
    [
      'PDF trop long',
      { ...accepted, pdf: { ...pdf, status: 'FAILED', failureReason: '3 pages.' } },
      { kind: 'failed', reason: '3 pages.' },
    ],
    ['CV importé', { ...revision, status: 'SUCCEEDED', resumeMode: 'IMPORTED' }, { kind: 'ready' }],
    ['prêt', { ...accepted, pdf: { ...pdf, status: 'SUCCEEDED' } }, { kind: 'ready' }],
  ] as const)('%s', (_, value, expected) => {
    expect(stageOf({ ...value, issues: [] })).toEqual(expected);
  });
});

it('assemble la lettre en paragraphes', () => {
  expect(
    letterText([
      [{ kind: 'connective', text: 'Madame, Monsieur,' }],
      [
        { kind: 'claim', text: 'Un.', sourceIds: ['exp-1'] },
        { kind: 'offer', text: 'Deux.', sourceIds: ['offer.p-1'] },
      ],
    ]),
  ).toBe('Madame, Monsieur,\n\nUn. Deux.');
});

it('donne un identifiant libre et garde celui des compétences inchangées', () => {
  expect(nextId('exp', [{ id: 'exp-1' }, { id: 'exp-3' }])).toBe('exp-2');
  const profile = { ...emptyProfile('a@b.fr'), skills: [{ id: 'skill-2', name: 'React' }] };
  expect(renameSkills(profile, ['Go', 'React', 'SQL', 'Go'])).toEqual([
    { id: 'skill-1', name: 'Go' },
    { id: 'skill-2', name: 'React' },
    { id: 'skill-3', name: 'SQL' },
  ]);
});

it('décrit les erreurs par champ, en français', () => {
  const profile = emptyProfile('pas-une-adresse');
  profile.education.push({
    id: 'edu-1',
    school: 'École',
    degree: 'Master',
    startDate: '2020-01',
    endDate: '2019-01',
  });
  const { error } = masterProfileSchema.safeParse(profile, { error: describeIssue });
  expect(Object.fromEntries(fieldErrors(error))).toEqual({
    'contact.fullName': 'Champ obligatoire',
    'contact.email': 'Adresse e-mail invalide',
    'education.0.endDate': 'la fin précède le début',
  });
});

it('mergeResume complète le profil sans rien remplacer', () => {
  const blank = emptyProfile('compte@exemple.fr');
  const experience = {
    title: 'Dev',
    company: 'Acme',
    location: null,
    startDate: '2020-01',
    endDate: null,
    achievements: ['Mission'],
    stack: [],
  };
  const draft = {
    contact: {
      fullName: 'Camille Martin',
      email: 'cv@exemple.fr',
      phone: null,
      location: 'Lyon',
      links: [],
    },
    experiences: [experience, { ...experience, startDate: '2022-01' }],
    projects: [],
    skills: ['React', 'Go'],
    education: [],
    languages: [],
    notes: [],
  };
  const known = {
    ...blank,
    contact: { ...blank.contact, location: 'Paris' },
    skills: [{ id: 'skill-1', name: 'react' }],
  };

  const merged = mergeResume(known, draft);
  expect(merged.contact).toMatchObject({
    fullName: 'Camille Martin',
    email: 'compte@exemple.fr',
    location: 'Paris',
  });
  expect(merged.skills).toEqual([
    { id: 'skill-1', name: 'react' },
    { id: 'skill-2', name: 'Go' },
  ]);
  expect(merged.experiences.map(({ id }) => id)).toEqual(['exp-1', 'exp-2']);
  expect(masterProfileSchema.safeParse(merged).success).toBe(true);
  const [first] = merged.experiences;
  const broken = { ...merged, experiences: first ? [first, { ...first, startDate: '' }] : [] };
  expect(completeOnly(broken).experiences).toEqual([first]);
  // Un second import du même CV n'ajoute rien.
  expect(mergeResume(merged, draft)).toEqual(merged);
});

it('exige un contrat et une ville, sauf en télétravail seul', () => {
  const { searchCriteria } = emptyProfile('a@b.fr');
  expect(searchGaps(searchCriteria)).toHaveLength(2);
  const complete = { ...searchCriteria, contractTypes: ['CDI' as const], locations: ['Lyon'] };
  expect(searchGaps(complete)).toEqual([]);
  expect(searchGaps({ ...complete, locations: [], remoteModes: ['REMOTE'] })).toEqual([]);
  expect(
    searchGaps({ ...complete, locations: [], remoteModes: ['REMOTE', 'HYBRID'] }),
  ).toHaveLength(1);
});
