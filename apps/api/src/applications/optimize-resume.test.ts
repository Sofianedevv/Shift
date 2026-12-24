import { type MasterProfile, masterProfileSchema } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import type { GenerationRequest } from '../ai/llm.provider.js';
import type { Zone, ZoneEdit } from '../pdf/resume-editor.js';
import { snapshotOffer } from './offer-snapshot.js';
import { optimizeResume, wantedFirst } from './optimize-resume.js';

const profile: MasterProfile = masterProfileSchema.parse({
  contact: {
    fullName: 'Camille Test',
    email: 'c@exemple.fr',
    phone: null,
    location: null,
    links: [],
  },
  experiences: ['exp-1', 'exp-2'].map((id, index) => ({
    id,
    company: index === 0 ? 'Acme' : 'Globex',
    title: 'Développeuse',
    location: null,
    startDate: '2021',
    endDate: null,
    stack: index === 0 ? ['React', 'Node.js'] : ['Java'],
    achievements: [{ id: 'a', text: 'Refonte du portail client', metrics: [] }],
  })),
  projects: [],
  skills: ['Java', 'React', 'Node.js'].map((name, index) => ({
    id: `skill-${String(index)}`,
    name,
  })),
  education: [],
  languages: [],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});

const offer = snapshotOffer({
  title: 'Développeur React',
  company: 'Initech',
  location: 'Paris',
  stackTags: ['React', 'Node.js', 'Kafka'],
  descriptionRaw: 'Vous maîtrisez React, Node.js et Kafka.',
});

const zone = (id: string, kind: Zone['kind'], text: string): Zone => ({
  id,
  kind,
  text,
  maxChars: 80,
  forbiddenChars: '',
});
const editor = {
  zones: [
    zone('cv.headline', 'headline', 'Développeuse Full Stack'),
    zone('cv.skills-1', 'skills', 'Java, React, Node.js'),
    zone('exp-1.a', 'achievement', 'Refonte du portail client'),
  ],
  misfit: ({ text }: ZoneEdit) => (text.length > 80 ? 'trop long : 80 caractères au plus' : null),
};
const headline = {
  zoneId: 'cv.headline',
  text: 'Développeuse Full Stack React / Node.js',
  sourceIds: ['cv.headline', 'exp-1'],
};

/** Le modèle rend toujours les mêmes réécritures ; `inputs` garde ce qu'il a reçu. */
async function optimize(edits: object[], coverLetter: unknown = null) {
  const inputs: string[] = [];
  const llm = {
    generate: <T>({ schema, input }: GenerationRequest<T>) => {
      inputs.push(input);
      return Promise.resolve(schema.parse({ edits, coverLetter }));
    },
  };
  const result = await optimizeResume(llm, editor, profile, offer, coverLetter !== null);
  return {
    ...result,
    inputs,
    texts: Object.fromEntries((result.content.edits ?? []).map((edit) => [edit.zoneId, edit.text])),
    reasons: result.issues.map(({ reason }) => reason).join('\n'),
  };
}

describe('optimizeResume', () => {
  it('vise l’offre par le titre et place ses technologies en tête des compétences', async () => {
    const { accepted, issues, content, inputs } = await optimize([headline]);
    expect({ accepted, issues }).toEqual({ accepted: true, issues: [] });
    expect(content.edits).toEqual([
      { ...headline, kind: 'headline', before: 'Développeuse Full Stack' },
      {
        zoneId: 'cv.skills-1',
        kind: 'skills',
        before: 'Java, React, Node.js',
        text: 'React, Node.js, Java',
        sourceIds: [],
      },
    ]);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).not.toContain('Camille');
    expect(inputs[0]).not.toContain('c@exemple.fr');
  });

  it('refuse une technologie de l’offre absente du profil et garde le texte d’origine', async () => {
    const { accepted, reasons, texts, inputs } = await optimize([
      headline,
      { zoneId: 'exp-1.a', text: 'Refonte du portail client avec Kafka', sourceIds: ['exp-1.a'] },
    ]);
    expect(reasons).toContain('Kafka');
    expect(texts).not.toHaveProperty('exp-1.a');
    expect(texts).toHaveProperty(['cv.headline']);
    expect(accepted).toBe(true);
    expect(inputs).toHaveLength(3);
  });

  it.each([
    ['un titre sans les technologies de l’offre', { ...headline, text: 'Développeuse' }, 'titre'],
    ['un texte trop long', { ...headline, text: `${headline.text} ${'et '.repeat(30)}` }, 'long'],
    ['une zone inconnue', { ...headline, zoneId: 'exp-9' }, 'zone inconnue'],
    [
      'une source d’un autre poste',
      { zoneId: 'exp-1.a', text: 'Refonte du portail en Java', sourceIds: ['exp-1.a', 'exp-2'] },
      'source étrangère',
    ],
  ])('refuse %s', async (_, edit, reason) => {
    const { reasons, texts } = await optimize([edit]);
    expect(reasons).toContain(reason);
    expect(Object.keys(texts)).toEqual(['cv.skills-1']);
  });

  it('rejette le dossier si la lettre invente un fait', async () => {
    const { accepted } = await optimize(
      [headline],
      [[{ kind: 'claim', text: 'J’ai déployé Kafka chez Acme.', sourceIds: ['exp-1'] }]],
    );
    expect(accepted).toBe(false);
  });
});

describe('wantedFirst', () => {
  it('garde le séparateur, le point final et l’ordre des autres compétences', () => {
    expect(wantedFirst({ text: 'Java · Go · React.' }, ['React'])).toBe('React · Java · Go.');
  });
});
