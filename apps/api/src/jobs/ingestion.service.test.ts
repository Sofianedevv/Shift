import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import type { JobQueues } from '../queues/job-queues.service.js';
import { IngestionService } from './ingestion.service.js';
import type { OffersService } from './offers.service.js';

function setup({ claimed = 1, attempts = 1, url = 'http://127.0.0.1/' } = {}) {
  const updateMany = vi.fn().mockResolvedValue({ count: claimed });
  const run = { id: 'run', source: 'manual-url', url, attempts };
  const prisma = {
    ingestionRun: { updateMany, findUniqueOrThrow: () => Promise.resolve(run) },
  } as unknown as PrismaService;
  const unused: unknown = {};
  const service = new IngestionService(prisma, unused as JobQueues, unused as OffersService, {
    API_PORT: 1,
    DATABASE_URL: '',
    REDIS_URL: '',
    OPENAI_API_KEY: '',
    LLM_MODEL: '',
    PDF_DIR: '',
    JOB_SOURCES: [],
  });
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
