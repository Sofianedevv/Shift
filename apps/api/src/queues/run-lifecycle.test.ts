import { UnrecoverableError } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { RunError } from './run-error.js';
import { executeRun, type RunTable } from './run-lifecycle.js';

/** Une seule ligne, avec le filtrage utile de `updateMany`. */
function setup(row: { status: string; token: string | null; attempts: number }) {
  const table: RunTable = {
    updateMany: ({ where, data }) => {
      const matches =
        (where.status === undefined || where.status === row.status) &&
        (where.token === undefined || where.token === row.token) &&
        (where.attempts === undefined || row.attempts >= where.attempts.gte);
      if (matches) {
        const { attempts, ...rest } = data;
        Object.assign(row, rest);
        row.attempts += attempts?.increment ?? 0;
      }
      return Promise.resolve({ count: matches ? 1 : 0 });
    },
    findMany: () => Promise.resolve([]),
  };
  return { row, run: (work: () => Promise<void>) => executeRun(table, 'id', work) };
}

const pending = (attempts = 0) => setup({ status: 'PENDING', token: null, attempts });

describe('executeRun', () => {
  it('ne fait rien si un autre worker a pris le traitement', async () => {
    const work = vi.fn();
    await setup({ status: 'RUNNING', token: 'autre', attempts: 1 }).run(work);
    expect(work).not.toHaveBeenCalled();
  });

  it.each([
    [0, 'PENDING'],
    [2, 'FAILED'],
  ])('après %i essais, une panne temporaire mène à %s', async (attempts, status) => {
    const { row, run } = pending(attempts);
    const error = new RunError('panne', { retryable: true });
    await expect(run(() => Promise.reject(error))).rejects.toBe(error);
    expect(row).toMatchObject({ status, token: null, failureReason: 'panne' });
  });

  it('un refus définitif échoue au premier essai, sans reprise par BullMQ', async () => {
    const { row, run } = pending();
    const failed = run(() => Promise.reject(new RunError('trop long')));
    await expect(failed).rejects.toBeInstanceOf(UnrecoverableError);
    expect(row).toMatchObject({ status: 'FAILED', failureReason: 'trop long' });
  });

  it('n’expose pas le message d’une erreur inconnue', async () => {
    const { row, run } = pending();
    const failed = run(() => Promise.reject(new Error('contenu privé')));
    // BullMQ copie ce message dans Redis.
    await expect(failed).rejects.toThrow(
      /^Un problème technique est survenu\. Réessayez dans un instant\.$/,
    );
    expect(row).toMatchObject({
      failureReason: 'Un problème technique est survenu. Réessayez dans un instant.',
    });
  });
});
