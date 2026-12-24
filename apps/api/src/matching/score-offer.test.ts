import { masterProfileSchema } from '@shift/shared';
import { expect, it, vi } from 'vitest';
import { type MatchScore, scoreOffer } from './score-offer.js';

const profile = masterProfileSchema.parse({
  contact: {
    fullName: 'Camille Test',
    email: 'camille@exemple.fr',
    phone: null,
    location: null,
    links: [],
  },
  experiences: [],
  projects: [],
  skills: [
    { id: 'skill-1', name: 'TypeScript' },
    { id: 'skill-2', name: 'PostgreSQL' },
  ],
  education: [],
  languages: [],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});
const offer = {
  title: 'Dev backend',
  company: 'Initech',
  descriptionRaw: 'TypeScript, Postgres et Kafka.',
  stackTags: [],
};
const valid: MatchScore = {
  score: 70,
  matchedSkills: ['TypeScript', 'Postgres'],
  missingSkills: ['Kafka'],
  rationale: 'Le socle TypeScript est couvert. Kafka manque.',
};

function run(reply: MatchScore) {
  const generate = vi.fn().mockResolvedValue(reply);
  return { generate, result: scoreOffer({ generate }, profile, offer) };
}

it('rend un score dont chaque compétence est vérifiée, sans transmettre les coordonnées', async () => {
  const { generate, result } = run(valid);
  expect(await result).toEqual(valid);
  expect(JSON.stringify(generate.mock.lastCall)).not.toMatch(/camille/i);
});

it.each([
  ['une compétence prêtée au candidat', { matchedSkills: ['Kafka'] }],
  ['un manque que le profil couvre', { missingSkills: ['PostgreSQL'] }],
  ['un manque que l’offre ne demande pas', { missingSkills: ['Rust'] }],
  ['un nom inventé dans l’explication', { rationale: 'Bonne maîtrise de Terraform.' }],
])('refuse %s', async (_case, change) => {
  const { generate, result } = run({ ...valid, ...change });
  await expect(result).rejects.toMatchObject({ name: 'RunError', retryable: false });
  expect(generate).toHaveBeenCalledTimes(3);
});
