import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@shift/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';

let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  await app.listen(0, '127.0.0.1');
});

afterAll(() => app.close());

it('GET /health respecte le contrat partagé', async () => {
  const response = await fetch(`${await app.getUrl()}/health`);
  expect(response.status).toBe(200);
  expect(healthResponseSchema.parse(await response.json())).toEqual({ status: 'ok' });
});
