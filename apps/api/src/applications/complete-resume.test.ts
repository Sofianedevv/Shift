import { type MasterProfile, masterProfileSchema, type TailoredResume } from '@shift/shared';
import { expect, it } from 'vitest';
import { checkContent } from './check-content.js';
import { completeResume } from './complete-resume.js';
import { snapshotOffer } from './offer-snapshot.js';

const achievement = (id: string, text: string) => ({ id, text, metrics: [] });
const experience = {
  company: 'Acme',
  title: 'Développeuse',
  location: null,
  startDate: '2021-03',
  endDate: null,
  stack: [],
};
const profile: MasterProfile = masterProfileSchema.parse({
  contact: { fullName: 'C', email: 'c@exemple.fr', phone: null, location: null, links: [] },
  experiences: [
    {
      ...experience,
      id: 'exp-1',
      achievements: [
        achievement('api', 'API TypeScript livrée'),
        {
          id: 'build',
          text: 'Build accéléré',
          metrics: [{ label: 'temps de build', value: -40, unit: '%' }],
        },
      ],
    },
    { ...experience, id: 'exp-2', achievements: [achievement('sql', 'Requêtes PostgreSQL')] },
    { ...experience, id: 'exp-3', achievements: [] },
  ],
  projects: [
    {
      id: 'pro-1',
      name: 'Carnet',
      description: 'Carnet de notes en React',
      url: null,
      stack: [],
      achievements: [achievement('users', '200 utilisateurs')],
    },
  ],
  skills: [
    { id: 'skill-1', name: 'React' },
    { id: 'skill-2', name: 'TypeScript' },
  ],
  education: [],
  languages: [],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});
const written = { text: 'Livraison d’une API TypeScript.', sourceIds: ['exp-1.api'] };
const resume: TailoredResume = {
  summary: [],
  experiences: [{ experienceId: 'exp-1', bullets: [written] }],
  projects: [],
  skillIds: ['skill-2'],
};

it('ajoute, avec les mots du profil, tout ce que le modèle a oublié', () => {
  const complete = completeResume(resume, profile);
  expect(complete).toEqual({
    summary: [],
    experiences: [
      {
        experienceId: 'exp-1',
        bullets: [
          written,
          { text: 'Build accéléré (temps de build : -40 %)', sourceIds: ['exp-1.build'] },
        ],
      },
      {
        experienceId: 'exp-2',
        bullets: [{ text: 'Requêtes PostgreSQL', sourceIds: ['exp-2.sql'] }],
      },
      { experienceId: 'exp-3', bullets: [] },
    ],
    projects: [
      {
        projectId: 'pro-1',
        bullets: [
          { text: 'Carnet de notes en React', sourceIds: ['pro-1'] },
          { text: '200 utilisateurs', sourceIds: ['pro-1.users'] },
        ],
      },
    ],
    skillIds: ['skill-2', 'skill-1'],
  });
  expect(completeResume(complete, profile)).toEqual(complete);
  const offer = snapshotOffer({
    title: 'Dev',
    company: null,
    location: null,
    stackTags: [],
    descriptionRaw: 'React.',
  });
  expect(checkContent({ resume: complete, coverLetter: null }, profile, offer)).toEqual([]);
});
