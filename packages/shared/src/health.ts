import { z } from 'zod';

const dependencyStatusSchema = z.enum(['up', 'down']);

export const healthResponseSchema = z.strictObject({
  status: z.enum(['ok', 'error']),
  database: dependencyStatusSchema,
  redis: dependencyStatusSchema,
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
