import { masterProfileSchema } from '@shift/shared';
import { expect, it } from 'vitest';
import { numbersIn } from './evidence.js';
import { buildFacts } from './facts.js';

it('garde le signe d’une métrique, sans gêner le contrôle des nombres', () => {
  const metrics = [{ label: 'temps de chargement', value: -35, unit: '%' }];
  const profile = masterProfileSchema.parse({
    contact: { fullName: 'Test', email: 't@exemple.fr', phone: null, location: null, links: [] },
    experiences: [],
    projects: [
      {
        id: 'proj-1',
        name: 'Agenda',
        description: 'Application',
        url: null,
        stack: [],
        achievements: [{ id: 'perf', text: 'Requêtes optimisées', metrics }],
      },
    ],
    skills: [],
    education: [],
    languages: [],
    searchCriteria: {
      contractTypes: [],
      remoteModes: [],
      locations: [],
      excludedTitleKeywords: [],
    },
  });
  const fact = buildFacts(profile).get('proj-1.perf') ?? '';
  expect(fact).toContain('temps de chargement : -35 %');
  expect(numbersIn(fact)).toEqual(numbersIn('Temps de chargement réduit de 35 %'));
});
