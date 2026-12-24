import {
  type ApplicationContent,
  type CoverLetter,
  type MasterProfile,
  masterProfileSchema,
} from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { checkContent } from './check-content.js';
import { snapshotOffer } from './offer-snapshot.js';

const profile: MasterProfile = masterProfileSchema.parse({
  contact: {
    fullName: 'Camille Test',
    email: 'c@exemple.fr',
    phone: null,
    location: null,
    links: [],
  },
  experiences: [
    {
      id: 'exp-1',
      company: 'Acme',
      title: 'Développeuse',
      location: 'Lyon',
      startDate: '2021-03',
      endDate: null,
      stack: ['TypeScript', 'React'],
      achievements: [
        {
          id: 'build',
          text: 'Temps de build du monorepo TypeScript réduit',
          metrics: [{ label: 'temps de build', value: -40, unit: '%' }],
        },
        { id: 'proto', text: 'A participé à un prototype React', metrics: [] },
        { id: 'java', text: '5 ans de maintenance Java', metrics: [] },
      ],
    },
    {
      id: 'exp-2',
      company: 'Globex',
      title: 'Stagiaire',
      location: null,
      startDate: '2020-01',
      endDate: '2020-06',
      stack: ['PostgreSQL'],
      achievements: [{ id: 'sql', text: 'Requêtes PostgreSQL optimisées', metrics: [] }],
    },
  ],
  projects: [],
  skills: [{ id: 'skill-1', name: 'TypeScript' }],
  education: [
    {
      id: 'edu-1',
      school: 'Université Lyon 1',
      degree: 'Licence informatique',
      startDate: '2017-09',
      endDate: '2020-06',
    },
  ],
  languages: [{ id: 'lang-1', name: 'Français', level: 'NATIVE' }],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});

const offer = snapshotOffer({
  title: 'Lead Developer',
  company: 'Initech',
  location: 'Paris',
  stackTags: ['Kafka', 'kedro'],
  descriptionRaw: 'Nous cherchons 3 personnes.\nVous connaissez Kafka.',
});

const build = {
  text: 'Réduction de 40 % du temps de build d’un monorepo TypeScript.',
  sourceIds: ['exp-1.build'],
};

function reasons(resume: Partial<ApplicationContent['resume']>, coverLetter?: CoverLetter): string {
  const content: ApplicationContent = {
    resume: {
      summary: [],
      experiences: [{ experienceId: 'exp-1', bullets: [build] }],
      projects: [],
      skillIds: ['skill-1'],
      ...resume,
    },
    coverLetter: coverLetter ?? null,
  };
  return checkContent(content, profile, offer)
    .map(({ reason }) => reason)
    .join('\n');
}

const bullet = (text: string, ...sourceIds: string[]) =>
  reasons({ experiences: [{ experienceId: 'exp-1', bullets: [{ text, sourceIds }] }] });
const summary = (text: string, ...sourceIds: string[]) =>
  reasons({ summary: [{ text, sourceIds }] });
const letter = (...sentences: CoverLetter[number]) => reasons({}, [sentences]);

describe('checkContent accepte', () => {
  it('des faits reformulés, réordonnés et sourcés', () => {
    expect(
      reasons(
        {
          summary: [
            { text: 'Développeuse TypeScript et React chez Acme.', sourceIds: ['exp-1'] },
            { text: 'Titulaire d’une licence informatique.', sourceIds: ['edu-1'] },
          ],
          experiences: [
            {
              experienceId: 'exp-2',
              bullets: [{ text: 'Optimisation de requêtes Postgres.', sourceIds: ['exp-2.sql'] }],
            },
            { experienceId: 'exp-1', bullets: [build] },
          ],
        },
        [
          [{ kind: 'connective', text: 'Madame, Monsieur,' }],
          [
            {
              kind: 'offer',
              text: 'Initech recherche 3 personnes.',
              sourceIds: ['offer.p-1', 'offer.p-2'],
            },
            { kind: 'claim', text: 'J’ai rejoint Acme en mars 2021.', sourceIds: ['exp-1'] },
          ],
        ],
      ),
    ).toBe('');
  });
});

describe('checkContent refuse', () => {
  it.each([
    ['une technologie de l’offre', 'Flux Kafka mis en place.', '« Kafka »'],
    ['une technologie en minuscules', 'Pipeline kubernetes déployé.', '« Kubernetes »'],
    ['un tag inconnu de l’offre', 'Pipeline kedro déployé.', '« kedro »'],
    ['un employeur', 'Mission menée pour Umbrella.', '« Umbrella »'],
    ['un intitulé gonflé repris de l’offre', 'Rôle de lead developer.', '« Lead Developer »'],
    ['un chiffre arrondi', 'Temps de build réduit de 50 %.', 'nombre 50%'],
    ['une durée en lettres', 'Dix ans de build.', 'nombre 10'],
  ])('%s', (_case, text, expected) => {
    expect(bullet(text, 'exp-1.build')).toContain(expected);
  });

  it.each([
    ['un diplôme', 'Titulaire d’un master informatique.', '« master »'],
    ['un sigle de diplôme', 'Diplôme MBA obtenu.', '« MBA »'],
    ['une école', 'Licence informatique de Polytechnique.', '« Polytechnique »'],
    ['une date', 'Licence informatique obtenue en 2019.', 'nombre 2019'],
    ['un mois', 'Licence informatique obtenue en mai 2020.', '« mai »'],
  ])('%s', (_case, text, expected) => {
    expect(summary(text, 'edu-1')).toContain(expected);
  });

  it('une langue non déclarée', () => {
    expect(summary('Pratique de l’anglais.', 'lang-1')).toContain('« anglais »');
  });

  it('un nombre et une technologie de deux faits différents', () => {
    expect(bullet('5 ans de React.', 'exp-1.java', 'exp-1.proto')).toContain('faits différents');
  });

  it('une source inconnue ou d’une autre expérience', () => {
    expect(bullet('Build réduit.', 'exp-1.absent')).toContain('source inconnue');
    expect(bullet('Requêtes PostgreSQL optimisées.', 'exp-2.sql')).toContain('source étrangère');
  });

  it('un identifiant d’expérience ou de compétence inventé, un doublon, un CV vide', () => {
    expect(reasons({ skillIds: ['skill-9'] })).toContain('compétence inconnue');
    expect(reasons({ skillIds: ['skill-1', 'skill-1'] })).toContain('deux fois');
    expect(reasons({ experiences: [{ experienceId: 'exp-9', bullets: [build] }] })).toContain(
      'expérience ou projet inconnu',
    );
    expect(reasons({ experiences: [] })).toContain('aucune expérience');
  });

  it('dans la lettre, une technologie de l’offre attribuée au candidat', () => {
    const text = 'Je maîtrise Kafka.';
    expect(letter({ kind: 'claim', text, sourceIds: ['exp-1'] })).toContain('« Kafka »');
    // Le même mensonge déguisé en phrase sur l'offre.
    expect(letter({ kind: 'offer', text, sourceIds: ['offer.p-3'] })).toContain(
      'parle du candidat',
    );
  });
});

/** Limites annoncées par l'ADR-003 : si l'une est un jour détectée, mettre l'ADR à jour. */
describe('checkContent ne détecte pas', () => {
  it('un rôle exagéré sans chiffre ni nom', () => {
    expect(bullet('A dirigé un prototype React.', 'exp-1.proto')).toBe('');
  });

  it('une technologie inconnue écrite en minuscules', () => {
    expect(bullet('Build réduit avec zorglub.', 'exp-1.build')).toBe('');
  });

  it('une affirmation sur le candidat sans première personne', () => {
    const text = 'Kafka fait partie des outils maîtrisés.';
    expect(letter({ kind: 'offer', text, sourceIds: ['offer.p-3'] })).toBe('');
  });
});
