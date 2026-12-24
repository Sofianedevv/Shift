import { expect, it } from 'vitest';
import { safeError } from './safe-error.js';

it('conserve le message et la cause d’une erreur ordinaire', () => {
  const logged = safeError(new Error('délai dépassé', { cause: new Error('réseau') }));
  expect(logged).toMatchObject({ message: 'délai dépassé', cause: { message: 'réseau' } });
});

it('écarte le message d’une erreur Prisma, pile comprise', () => {
  const error = new Error('Invalid invocation:\n{ content: "Jeanne Martin" }');
  error.name = 'PrismaClientValidationError';
  error.stack = `PrismaClientValidationError: ${error.message}\n    at create (profile.ts:1:1)`;
  expect(JSON.stringify(safeError(error))).not.toContain('Jeanne');
  expect(safeError(error)['stack']).toEqual(['    at create (profile.ts:1:1)']);
});
