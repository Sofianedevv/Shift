import { expect, it } from 'vitest';
import { feedWhere } from './job-feed.service.js';

const where = (filter: Parameters<typeof feedWhere>[2]) =>
  feedWhere('profil', 'moi', filter, ['React', 'react', 'React Native']).AND;

it('masque par défaut les offres écartées ou passées, sauf candidature commencée', () => {
  expect(where({})).toEqual([
    {
      OR: [
        {
          prefilterPassed: true,
          jobOffer: { triages: { none: { userId: 'moi', decision: 'PASSED' } } },
        },
        { jobOffer: { drafts: { some: { userId: 'moi' } } } },
      ],
    },
  ]);
  expect(where({ status: 'DISCARDED' })).toEqual([{ prefilterPassed: false }]);
});

it('sépare les offres à étudier, gardées et postulées', () => {
  const drafts = { none: { userId: 'moi' } };
  expect(where({ status: 'NEW' })).toEqual([
    { prefilterPassed: true, jobOffer: { drafts, triages: { none: { userId: 'moi' } } } },
  ]);
  expect(where({ status: 'KEPT' })).toEqual([
    { jobOffer: { drafts, triages: { some: { userId: 'moi', decision: 'KEPT' } } } },
  ]);
  expect(where({ status: 'APPLIED' })).toEqual([
    { jobOffer: { drafts, triages: { some: { userId: 'moi', decision: 'APPLIED' } } } },
  ]);
});

it('cumule les filtres et retrouve toutes les casses d’une technologie', () => {
  expect(where({ status: 'SENT', minScore: 70, remote: 'REMOTE', stack: 'REACT' })).toEqual([
    { jobOffer: { drafts: { some: { userId: 'moi', status: 'SENT' } } } },
    { score: { gte: 70 } },
    { jobOffer: { remoteMode: 'REMOTE' } },
    {
      OR: [
        { jobOffer: { stackTags: { hasSome: ['React', 'react'] } } },
        { matchedSkills: { hasSome: ['React', 'react'] } },
        { gaps: { hasSome: ['React', 'react'] } },
      ],
    },
  ]);
});
