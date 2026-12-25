import { expect, it } from 'vitest';
import { decisionOf, type Job, remaining } from './deck';

function job(id: string): Job {
  const criterion = { score: 0, reason: '' };
  return {
    id,
    title: id,
    company: null,
    location: null,
    remoteMode: 'UNKNOWN',
    contractType: 'UNKNOWN',
    stackTags: [],
    status: 'NEW',
    triage: null,
    match: {
      totalScore: 0,
      label: 'LOW',
      discarded: false,
      justification: '',
      breakdown: {
        skills: { score: 0, max: 55, matched: [], missing: [] },
        role: { ...criterion, max: 20 },
        experience: { ...criterion, max: 15 },
        contract: { ...criterion, max: 10 },
      },
    },
  };
}
const [a, b, c] = [job('a'), job('b'), job('c')];

it.each([
  [200, 'KEPT'],
  [-200, 'PASSED'],
  [40, null],
  [-40, null],
])('un geste de %i px → %s', (offset, decision) => {
  expect(decisionOf(offset)).toBe(decision);
});

it('masque une offre triée que le serveur renvoie encore', () => {
  expect(remaining([a, b, c], [{ job: a, decision: 'KEPT' }], [])).toEqual([b, c]);
});

it('remet en tête une offre reprise, sans la doubler', () => {
  expect(remaining([b, c], [], [a])).toEqual([a, b, c]);
  expect(remaining([a, b, c], [], [a])).toEqual([a, b, c]);
  expect(remaining([b, c], [{ job: a, decision: 'PASSED' }], [a])).toEqual([b, c]);
});
