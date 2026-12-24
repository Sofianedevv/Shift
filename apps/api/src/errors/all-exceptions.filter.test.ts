import { expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { toHttpException } from './all-exceptions.filter.js';

it.each([
  ['P2002', 409],
  ['P2003', 409],
  ['P2025', 404],
  ['P1001', undefined],
])('traduit %s en %s', (code, status) => {
  const error = new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: '7' });
  expect(toHttpException(error)?.getStatus()).toBe(status);
});
