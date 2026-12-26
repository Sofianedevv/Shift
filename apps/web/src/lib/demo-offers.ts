import type { Job } from './filters';

const base = {
  contractType: 'CDI',
  remoteMode: 'HYBRID',
  stackTags: [],
  applyUrl: null,
  applyEmail: null,
  status: 'NEW',
  triage: null,
  revision: null,
} satisfies Partial<Job>;
const screened = { discarded: false, justification: '' };
const contract = { score: 10, max: 10, reason: 'Contrat recherché' } as const;

/** Offres fictives de la page de présentation, toujours annoncées comme des exemples. */
export const DEMO_OFFERS: Job[] = [
  {
    ...base,
    id: 'exemple-1',
    title: 'Webdesigner',
    company: 'Atelier Corvus',
    location: 'Nantes',
    match: {
      ...screened,
      totalScore: 89,
      label: 'EXCELLENT',
      breakdown: {
        skills: {
          score: 44,
          max: 55,
          matched: ['Figma', 'HTML', 'CSS', 'Jira'],
          missing: ['JavaScript'],
        },
        role: { score: 20, max: 20, reason: 'Correspond à votre poste « Webdesigner »' },
        experience: { score: 15, max: 15, reason: '3 ans attendus, 5 ans dans le profil' },
        contract,
      },
    },
  },
  {
    ...base,
    id: 'exemple-2',
    title: 'Chef de projet web',
    company: 'Quai Nord',
    location: 'Lyon',
    match: {
      ...screened,
      totalScore: 72,
      label: 'GOOD',
      breakdown: {
        skills: {
          score: 37,
          max: 55,
          matched: ['Figma', 'Jira'],
          missing: ['Scrum'],
        },
        role: {
          score: 10,
          max: 20,
          reason: 'Proche en partie de votre poste « Webdesigner »',
        },
        experience: { score: 15, max: 15, reason: '4 ans attendus, 5 ans dans le profil' },
        contract,
      },
    },
  },
  {
    ...base,
    id: 'exemple-3',
    title: 'Analyste de données',
    company: 'Observatoire du Fret',
    location: 'Bordeaux',
    remoteMode: 'REMOTE',
    match: {
      ...screened,
      totalScore: 39,
      label: 'LOW',
      breakdown: {
        skills: {
          score: 14,
          max: 55,
          matched: ['Jira'],
          missing: ['Power BI', 'SQL', 'Python'],
        },
        role: { score: 0, max: 20, reason: 'Éloigné de votre poste « Webdesigner »' },
        experience: { score: 15, max: 15, reason: '3 ans attendus, 5 ans dans le profil' },
        contract,
      },
    },
  },
];
