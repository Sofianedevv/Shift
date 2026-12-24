import { z } from 'zod';
import { jobSourcesSchema } from './job-sources.js';

const jsonText = z.string().transform((text, context): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    context.addIssue({ code: 'custom', message: 'JSON invalide' });
    return z.NEVER;
  }
});

const envSchema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(3101),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JOB_SOURCES: jsonText.pipe(jobSourcesSchema).prefault('[]'),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables d'environnement invalides :\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
