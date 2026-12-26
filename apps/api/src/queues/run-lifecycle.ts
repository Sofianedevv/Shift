import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { z } from 'zod';
import { MAX_ATTEMPTS } from './queue-names.js';
import { storableError } from './run-error.js';

const HEARTBEAT_MS = 60_000;
const STALE_AFTER_MS = 5 * HEARTBEAT_MS;

const logger = new Logger('RunLifecycle');

export const runJobSchema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('run'), data: z.strictObject({ runId: z.uuid() }) }),
  z.object({ name: z.literal('sweep') }),
]);

type RunFilter = {
  id?: string;
  token?: string;
  status?: 'PENDING' | 'RUNNING';
  attempts?: { gte: number };
  updatedAt?: { lt: Date };
};

type RunUpdate = {
  status?: 'PENDING' | 'RUNNING' | 'FAILED';
  token: string | null;
  attempts?: { increment: number };
  failureReason?: string;
};

/** Ce que ce cycle attend d'une table Prisma qui porte l'état d'un traitement. */
export type RunTable = {
  updateMany(args: { where: RunFilter; data: RunUpdate }): PromiseLike<{ count: number }>;
  findMany(args: {
    where: { status: 'PENDING' };
    select: { id: true };
  }): PromiseLike<{ id: string }[]>;
};

/**
 * Prend un traitement, l'exécute et enregistre son échec éventuel (règles 3 et 4 de l'ADR-002).
 * `work` écrit lui-même son succès, à condition que `token` soit encore valide.
 */
export async function executeRun(
  table: RunTable,
  id: string,
  work: (token: string) => Promise<void>,
): Promise<void> {
  const token = randomUUID();
  const claimed = await table.updateMany({
    where: { id, status: 'PENDING' },
    data: { status: 'RUNNING', token, attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return;

  // Réécrire le jeton suffit à renouveler `updatedAt`.
  const beat = async () => {
    try {
      await table.updateMany({ where: { id, token }, data: { token } });
    } catch (err) {
      logger.error({ err, runId: id, msg: 'Battement de cœur non enregistré' });
    }
  };
  const heartbeat = setInterval(() => void beat(), HEARTBEAT_MS);
  try {
    await work(token);
  } catch (err) {
    const error = storableError(err);
    if (error !== err) logger.error({ err, runId: id, msg: 'Erreur technique du traitement' });
    const permanent = !error.retryable;
    const failureReason = error.message;
    await table.updateMany({
      where: { id, token, ...(!permanent && { attempts: { gte: MAX_ATTEMPTS } }) },
      data: { status: 'FAILED', token: null, failureReason },
    });
    // Sans effet si la ligne vient de passer à FAILED : son jeton est effacé.
    await table.updateMany({
      where: { id, token },
      data: { status: 'PENDING', token: null, failureReason },
    });
    if (permanent) throw new UnrecoverableError(error.message);
    throw error;
  } finally {
    clearInterval(heartbeat);
  }
}

/** Libère les traitements abandonnés, puis rend tous ceux à remettre en file. */
export async function recoverRuns(table: RunTable): Promise<string[]> {
  const stale = {
    status: 'RUNNING',
    updatedAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
  } as const;
  await table.updateMany({
    where: { ...stale, attempts: { gte: MAX_ATTEMPTS } },
    data: {
      status: 'FAILED',
      token: null,
      failureReason: 'Le traitement a été interrompu. Réessayez.',
    },
  });
  await table.updateMany({ where: stale, data: { status: 'PENDING', token: null } });
  const pending = await table.findMany({ where: { status: 'PENDING' }, select: { id: true } });
  return pending.map(({ id }) => id);
}
