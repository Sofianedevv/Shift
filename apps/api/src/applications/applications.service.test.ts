import { ConflictException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import type { Env } from '../config/env.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { JobQueues } from '../queues/job-queues.service.js';
import { ApplicationsService } from './applications.service.js';

const accepted = {
  id: 'rev-2',
  verdict: 'ACCEPTED',
  pdf: { status: 'SUCCEEDED' },
  resumeMode: 'TAILORED',
};

/** `status` est celui de la candidature en base ; une exception annule la transaction. */
function serviceWith(status: string, latest: object) {
  const draft = { status };
  const tx = {
    applicationDraft: {
      updateMany: ({
        where,
        data,
      }: {
        where: { status: { in: string[] } };
        data: { status: string };
      }) => {
        if (!where.status.in.includes(draft.status)) return Promise.resolve({ count: 0 });
        draft.status = data.status;
        return Promise.resolve({ count: 1 });
      },
    },
    applicationRevision: { findFirst: () => Promise.resolve(latest) },
  };
  const prisma = {
    $transaction: async (work: (client: typeof tx) => Promise<void>) => {
      const before = draft.status;
      try {
        await work(tx);
      } catch (error) {
        draft.status = before;
        throw error;
      }
    },
  } as unknown as PrismaService;
  const service = new ApplicationsService(prisma, {} as unknown as JobQueues, {} as Env);
  vi.spyOn(service, 'get').mockResolvedValue({} as Awaited<ReturnType<typeof service.get>>);
  return { service, draft };
}

it('valide, envoie, puis annule l’envoi de la dernière révision vérifiée', async () => {
  const { service, draft } = serviceWith('PREPARING', accepted);
  await service.update('id', { status: 'READY_TO_SEND', revisionId: 'rev-2' });
  expect(draft.status).toBe('READY_TO_SEND');
  await service.update('id', { status: 'SENT', revisionId: 'rev-2' });
  expect(draft.status).toBe('SENT');
  await service.update('id', { status: 'READY_TO_SEND', revisionId: 'rev-2' });
  expect(draft.status).toBe('READY_TO_SEND');
});

it('envoie le CV importé, sans verdict ni PDF produit', async () => {
  const imported = { id: 'rev-2', verdict: null, pdf: null, resumeMode: 'IMPORTED' };
  const { service, draft } = serviceWith('READY_TO_SEND', imported);
  await service.update('id', { status: 'SENT', revisionId: 'rev-2' });
  expect(draft.status).toBe('SENT');
});

it.each([
  ['révision remplacée', { ...accepted, id: 'rev-3' }],
  ['contenu refusé', { ...accepted, verdict: 'REJECTED' }],
  ['PDF absent', { ...accepted, pdf: null }],
])('refuse de valider : %s', async (_, latest) => {
  const { service, draft } = serviceWith('PREPARING', latest);
  await expect(
    service.update('id', { status: 'READY_TO_SEND', revisionId: 'rev-2' }),
  ).rejects.toThrow(ConflictException);
  expect(draft.status).toBe('PREPARING');
});

it('refuse d’envoyer un dossier non validé', async () => {
  const { service } = serviceWith('PREPARING', accepted);
  await expect(service.update('id', { status: 'SENT', revisionId: 'rev-2' })).rejects.toThrow(
    ConflictException,
  );
});
