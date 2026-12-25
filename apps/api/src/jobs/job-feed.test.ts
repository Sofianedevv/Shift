import { expect, it } from 'vitest';
import { feedWhere } from './job-feed.service.js';

const where = (filter: Parameters<typeof feedWhere>[2]) =>
  feedWhere('profil', 'moi', filter, ['React', 'react', 'React Native']).AND;

const undrafted = { drafts: { none: { userId: 'moi' } } };
const untouched = { ...undrafted, triages: { none: { userId: 'moi' } } };
const triaged = (decision: string) => ({
  jobOffer: { ...undrafted, triages: { some: { userId: 'moi', decision } } },
});
const drafted = (status: string) => ({
  jobOffer: { drafts: { some: { userId: 'moi', status } } },
});

it.each([
  ['NEW', { prefilterPassed: true, jobOffer: untouched }],
  ['TO_PREPARE', { OR: [triaged('KEPT'), drafted('PREPARING')] }],
  ['READY', drafted('READY_TO_SEND')],
  ['SENT', { OR: [triaged('APPLIED'), drafted('SENT')] }],
  ['DISCARDED', { OR: [triaged('PASSED'), { prefilterPassed: false, jobOffer: untouched }] }],
] as const)('range une offre à une seule étape : %s', (status, expected) => {
  expect(where({ status })).toEqual([expected]);
});

it('cherche chaque mot dans l’intitulé ou l’entreprise', () => {
  const contains = (word: string) => {
    const text = { contains: word, mode: 'insensitive' };
    return { jobOffer: { OR: [{ title: text }, { company: text }] } };
  };
  expect(where({ status: 'READY', q: 'backend  bastion' })).toEqual([
    drafted('READY_TO_SEND'),
    contains('backend'),
    contains('bastion'),
  ]);
});

it('cumule les filtres et retrouve toutes les casses d’une technologie', () => {
  expect(
    where({ status: 'READY', minScore: 70, remote: 'REMOTE', contract: 'CDI', stack: 'REACT' }),
  ).toEqual([
    drafted('READY_TO_SEND'),
    { score: { gte: 70 } },
    { jobOffer: { remoteMode: 'REMOTE' } },
    { jobOffer: { contractType: 'CDI' } },
    {
      OR: [
        { jobOffer: { stackTags: { hasSome: ['React', 'react'] } } },
        { matchedSkills: { hasSome: ['React', 'react'] } },
        { gaps: { hasSome: ['React', 'react'] } },
      ],
    },
  ]);
});
