import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../config/env.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { JobQueues } from '../queues/job-queues.service.js';
import { IngestionService } from './ingestion.service.js';
import type { OffersService } from './offers.service.js';
import { ArbeitnowAdapter } from './sources/arbeitnow.adapter.js';
import { IngestionError } from './sources/ingestion-error.js';
import { PublicAtsAdapter } from './sources/public-ats.adapter.js';

const env = parseEnv({
  DATABASE_URL: 'postgresql://h/b',
  REDIS_URL: 'redis://h',
  JWT_SECRET: 'x'.repeat(32),
});

function setup({ claimed = 1, attempts = 1, url = 'http://127.0.0.1/' } = {}) {
  const updateMany = vi.fn().mockResolvedValue({ count: claimed });
  const run = { id: 'run', source: 'manual-url', url, attempts };
  const prisma = {
    ingestionRun: { updateMany, findUniqueOrThrow: () => Promise.resolve(run) },
  } as unknown as PrismaService;
  const unused: unknown = {};
  const service = new IngestionService(prisma, unused as JobQueues, unused as OffersService, env);
  const outcome = () => updateMany.mock.lastCall?.[0] as unknown;
  return { service, updateMany, outcome };
}

describe('IngestionService.execute', () => {
  it('s’arrête si un autre worker a pris le traitement', async () => {
    const { service, updateMany } = setup({ claimed: 0 });
    await service.execute('run');
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('échoue sans nouvel essai sur un refus définitif', async () => {
    const { service, outcome } = setup();
    await expect(service.execute('run')).rejects.toThrow('Adresse refusée');
    expect(outcome()).toMatchObject({ data: { status: 'FAILED' } });
  });

  it.each([
    [1, 'PENDING'],
    [3, 'FAILED'],
  ])('après l’essai %i sur une panne temporaire, passe à %s', async (attempts, status) => {
    // `.invalid` ne se résout jamais (RFC 2606).
    const { service, outcome } = setup({ attempts, url: 'http://hote.invalid/' });
    await expect(service.execute('run')).rejects.toThrow('injoignable');
    expect(outcome()).toMatchObject({ data: { status, token: null } });
  });
});

describe('IngestionService.requestSync', () => {
  type Row = Record<string, unknown> & { id: string; attempts: number };

  /** Base en mémoire, et file qui exécute chaque collecte aussitôt, comme le ferait le worker. */
  function setupSync() {
    const rows: Row[] = [];
    const ingestionRun = {
      createManyAndReturn: ({ data }: { data: { source: string }[] }) => {
        const start = rows.length;
        for (const { source } of data) {
          rows.push({
            id: String(rows.length),
            source,
            url: null,
            status: 'PENDING',
            token: null,
            // Dernier essai permis : un échec est définitif.
            attempts: 2,
            failureReason: null,
            createdCount: 0,
            duplicateCount: 0,
            rejectedCount: 0,
          });
        }
        return Promise.resolve(rows.slice(start));
      },
      updateMany: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = rows.find(({ id }) => id === where.id);
        if (row) Object.assign(row, data, { attempts: 3 });
        return Promise.resolve({ count: row ? 1 : 0 });
      },
      findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
        Promise.resolve(rows.find(({ id }) => id === where.id)),
      findMany: () => Promise.resolve(rows),
    };
    const requestMatching = vi.fn().mockResolvedValue(undefined);
    const queues = {
      requestIngestion: (id: string) => service.execute(id).catch(() => undefined),
      requestMatching,
    };
    const offers = {
      storeNew: (_: string, found: unknown[]) => Promise.resolve(Math.min(1, found.length)),
    };
    const service: IngestionService = new IngestionService(
      { ingestionRun } as unknown as PrismaService,
      queues as unknown as JobQueues,
      offers as unknown as OffersService,
      env,
    );
    return { service, requestMatching };
  }

  it('garde les offres des autres sources quand l’une échoue, puis limite la fréquence', async () => {
    const offer = {
      ...{ externalId: '1', title: 'Dev', company: 'Acme', location: null, applyEmail: null },
      ...{ remoteMode: 'UNKNOWN' as const, contractType: 'UNKNOWN' as const, applyUrl: null },
      ...{ descriptionRaw: 'Poste', stackTags: [] },
    };
    vi.spyOn(ArbeitnowAdapter.prototype, 'fetchOffers').mockResolvedValue({
      offers: [offer, offer],
      rejectedCount: 1,
    });
    vi.spyOn(PublicAtsAdapter.prototype, 'fetchOffers')
      .mockResolvedValue({ offers: [], rejectedCount: 0 })
      .mockRejectedValueOnce(new IngestionError('api a répondu 503.', { retryable: true }));
    const { service, requestMatching } = setupSync();

    const result = await service.requestSync();
    expect(result).toMatchObject({ fetched: 3, inserted: 1, skippedDuplicates: 1 });
    expect(Object.values(result.errorsBySource)).toEqual(['api a répondu 503.']);
    expect(requestMatching).toHaveBeenCalled();
    expect(() => service.requestSync()).toThrow('Réessayez dans');
  });
});
