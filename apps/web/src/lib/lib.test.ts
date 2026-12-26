import { masterProfileSchema } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { letterText, stageOf } from './application';
import { canPrepare, canTriage, feedStatusOf, jobsHref, parseFilters, toQuery } from './filters';
import { describeSync, sentThisWeek, skillsReason, timeAgo } from './labels';
import {
  completeOnly,
  emptyProfile,
  mergeResume,
  nextId,
  renameSkills,
  scoreInputs,
  searchGaps,
} from './profile-draft';
import { describeIssue, fieldErrors } from './validation';

describe('parseFilters', () => {
  it('ignore les champs vides et les paramètres étrangers', () => {
    expect(parseFilters({ status: '', minScore: '70', stack: ' React ', import: 'x' })).toEqual({
      status: 'NEW',
      minScore: 70,
      stack: 'React',
      page: 1,
    });
  });

  it('ne filtre pas quand l’adresse est invalide', () => {
    expect(parseFilters({ status: 'INCONNU' })).toEqual({ status: 'NEW', page: 1 });
  });

  it('se relit après écriture', () => {
    const filter = { status: 'SENT', minScore: 0, page: 2 } as const;
    expect(parseFilters(toQuery(filter))).toEqual(filter);
  });

  it('écrit une adresse sans les valeurs par défaut', () => {
    expect(jobsHref({ status: 'NEW', page: 1 })).toBe('/jobs');
    expect(jobsHref({ status: 'READY', q: 'a&b', remote: undefined, page: 1 })).toBe(
      '/jobs?status=READY&q=a%26b',
    );
  });
});

it.each([
  ['NEW', null, false, 'NEW'],
  ['NEW', null, true, 'DISCARDED'],
  ['NEW', 'PASSED', false, 'DISCARDED'],
  ['NEW', 'KEPT', true, 'TO_PREPARE'],
  ['NEW', 'APPLIED', false, 'SENT'],
  ['PREPARING', 'PASSED', true, 'TO_PREPARE'],
  ['READY_TO_SEND', 'KEPT', false, 'READY'],
  ['SENT', null, false, 'SENT'],
] as const)('range %s, %s, écartée %s sous %s', (status, triage, discarded, expected) => {
  expect(feedStatusOf({ status, triage, match: { discarded } })).toBe(expected);
});

it('ne propose de trier qu’une offre sans dossier, que rien n’écarte ou déjà triée', () => {
  const offer = { status: 'NEW', triage: null, match: { discarded: false } } as const;
  expect(canTriage(offer)).toBe(true);
  expect(canTriage({ ...offer, status: 'PREPARING' })).toBe(false);
  expect(canTriage({ ...offer, match: { discarded: true } })).toBe(false);
  expect(canTriage({ ...offer, match: { discarded: true }, triage: 'KEPT' })).toBe(true);
});

it('ne propose de préparer qu’une offre sans dossier, ni écartée ni postulée', () => {
  const offer = { status: 'NEW', triage: 'KEPT', match: { discarded: false } } as const;
  expect(canPrepare(offer)).toBe(true);
  expect(canPrepare({ ...offer, status: 'PREPARING' })).toBe(false);
  expect(canPrepare({ ...offer, triage: 'APPLIED' })).toBe(false);
  expect(canPrepare({ ...offer, match: { discarded: true } })).toBe(false);
});

it.each([
  [0, [], [], 'Aucune technologie reconnue dans l’offre'],
  [28, ['React'], ['Vue'], '1 sur 2 dans votre CV'],
  [55, ['React', 'Node.js', 'Redis'], [], '3 sur 3 dans votre CV'],
  [40, ['React', 'Node.js'], [], '2 sur 2 dans votre CV, trop peu pour le maximum'],
  [
    47,
    ['React', 'Node.js', 'Redis'],
    [],
    '3 sur 3 dans votre CV, texte en partie proche du profil',
  ],
])('explique %s points sur 55 en compétences', (score, matched, missing, expected) => {
  expect(skillsReason({ score, max: 55, matched, missing })).toBe(expected);
});

it.each([
  [20, 'à l’instant'],
  [12 * 60, 'il y a 12 min'],
  [119 * 60, 'il y a 1 h'],
  [30 * 3_600, 'hier'],
])('date une collecte vieille de %i s', (seconds, expected) => {
  const now = Date.parse('2026-01-10T12:00:00Z');
  expect(timeAgo(new Date(now - seconds * 1_000).toISOString(), now).replace(/\s/g, ' ')).toBe(
    expected,
  );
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
  const pdf = {
    status: 'PENDING',
    failureReason: null,
    fileName: null,
    pageCount: null,
    letterFileName: null,
  } as const;
  const revision = {
    id: 'rev',
    status: 'PENDING',
    failureReason: null,
    verdict: null,
    resumeMode: 'OPTIMIZED',
    design: 'CLASSIC',
    withCoverLetter: false,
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
      'entre deux essais',
      { ...revision, failureReason: 'Panne.' },
      { kind: 'working', label: 'Un problème est survenu, nouvel essai automatique' },
    ],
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

it('montre ce que le score lit dans le profil, sans les éléments incomplets', () => {
  const blank = emptyProfile('a@b.fr');
  const weights = scoreInputs(blank).map(({ max, items }) => [max, items]);
  expect(weights).toEqual([
    [55, []],
    [20, []],
    [15, []],
    [10, []],
  ]);

  const job = {
    id: 'exp-1',
    company: 'Acme',
    title: 'Développeur',
    location: null,
    startDate: '2020-01',
    endDate: null,
    achievements: [],
    stack: ['TypeScript', 'Node.js'],
  };
  const filled = {
    ...blank,
    experiences: [job, { ...job, id: 'exp-2', company: '', stack: ['Cobol'] }],
    skills: [{ id: 'skill-1', name: 'TypeScript' }],
    searchCriteria: { ...blank.searchCriteria, contractTypes: ['INTERNSHIP' as const] },
  };
  expect(scoreInputs(filled).map(({ items }) => items)).toEqual([
    ['TypeScript', 'Node.js'],
    ['Développeur'],
    ['Acme (janvier 2020 – aujourd’hui)'],
    ['Stage'],
  ]);

  const searchCriteria = { ...filled.searchCriteria, targetTitles: ['Architecte'] };
  expect(scoreInputs({ ...filled, searchCriteria })[1]?.items).toEqual(['Architecte']);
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

it('compte les candidatures des sept derniers jours', () => {
  const sent = ['2026-12-25T09:00:00Z', '2026-12-18T10:00:01Z', '2026-12-18T10:00:00Z'].map(
    (sentAt) => ({ offerId: sentAt, title: 'Poste', company: null, sentAt }),
  );
  expect(sentThisWeek(sent, Date.parse('2026-12-25T10:00:00Z'))).toBe(2);
});
