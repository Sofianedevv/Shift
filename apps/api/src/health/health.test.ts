import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@shift/shared';
import { afterEach, expect, it } from 'vitest';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { HealthController } from './health.controller.js';

let app: INestApplication;

async function getHealth(redis: () => Promise<void>) {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      { provide: PrismaService, useValue: { $queryRaw: () => Promise.resolve([]) } },
      { provide: JobQueues, useValue: { ping: redis } },
    ],
  }).compile();
  app = moduleRef.createNestApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const response = await fetch(`${await app.getUrl()}/health`);
  return { status: response.status, body: healthResponseSchema.parse(await response.json()) };
}

afterEach(() => app.close());

it('répond 200 quand PostgreSQL et Redis répondent', async () => {
  expect(await getHealth(() => Promise.resolve())).toEqual({
    status: 200,
    body: { status: 'ok', database: 'up', redis: 'up' },
  });
});

it('répond 503 et nomme la dépendance en panne', async () => {
  expect(await getHealth(() => Promise.reject(new Error('panne')))).toEqual({
    status: 503,
    body: { status: 'error', database: 'up', redis: 'down' },
  });
});
