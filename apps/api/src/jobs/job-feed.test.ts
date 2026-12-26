import { jobFilterSchema } from '@shift/shared';
import { expect, it } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { placesIn } from './places.js';
import { feedWhere, JobFeedService } from './job-feed.service.js';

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

it('n’annonce pas une liste vide et complète si le worker finit pendant la lecture', async () => {
  // L'offre est notée juste après le premier comptage, quel qu'il soit.
  let scored = false;
  const count = (value: () => number) => () => {
    const result = value();
    scored = true;
    return Promise.resolve(result);
  };
  const prisma = {
    masterProfile: { findFirst: () => Promise.resolve({ id: 'profil' }) },
    $queryRaw: () => Promise.resolve([]),
    jobOffer: { groupBy: () => Promise.resolve([]), count: count(() => (scored ? 0 : 1)) },
    jobMatch: { count: count(() => (scored ? 1 : 0)), findMany: () => Promise.resolve([]) },
  } as unknown as PrismaService;
  const feed = await new JobFeedService(prisma).list('moi', jobFilterSchema.parse({}));
  expect(feed).toMatchObject({ total: 1, pendingCount: 1 });
});

it('compte chaque étape dans le lieu choisi, même si l’étape ouverte n’y a aucune offre', async () => {
  const counted: unknown[] = [];
  const prisma = {
    masterProfile: { findFirst: () => Promise.resolve({ id: 'profil' }) },
    $queryRaw: () => Promise.resolve([]),
    jobOffer: {
      count: () => Promise.resolve(0),
      // L'étape ouverte est vide ; les autres ont des offres à Lyon et à Berlin.
      groupBy: ({ where: { matches } }: { where: { matches: { some: object } } }) =>
        Promise.resolve(
          'AND' in matches.some ? [] : [{ location: 'Lyon' }, { location: 'Berlin' }],
        ),
    },
    jobMatch: {
      count: ({ where: { AND } }: { where: { AND: unknown[] } }) => {
        counted.push(AND[1]);
        return Promise.resolve(counted.length);
      },
      findMany: () => Promise.resolve([]),
    },
  } as unknown as PrismaService;
  const [place] = placesIn('Lyon');
  const feed = await new JobFeedService(prisma).list(
    'moi',
    jobFilterSchema.parse({ status: 'SENT', place }),
  );
  expect(counted).toEqual(Array(5).fill({ jobOffer: { location: { in: ['Lyon'] } } }));
  expect(feed.counts).toEqual({ NEW: 1, TO_PREPARE: 2, READY: 3, SENT: 4, DISCARDED: 5 });
  expect(feed.total).toBe(4);
});
