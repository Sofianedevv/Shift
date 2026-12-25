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
  /** `0.0.0.0` seulement dans un conteneur dont le port reste privé : le navigateur passe par le web. */
  API_HOST: z.union([z.ipv4(), z.ipv6()]).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(3101),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  /** Signe les jetons d'accès : le connaître permet d'ouvrir tous les comptes. */
  JWT_SECRET: z.string().min(32, '32 caractères au moins'),
  /** Adresse publique du web : seule origine admise par CORS ; en https, les cookies sont `Secure`. */
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .default('http://127.0.0.1:3100')
    .transform((url) => new URL(url).origin),
  /** Vide : la collecte fonctionne, mais tout appel au modèle échoue avec un motif explicite. */
  OPENAI_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().min(1).default('gpt-6.2-sol'),
  /** Relatif au dossier de lancement du worker. */
  PDF_DIR: z.string().min(1).default('storage/pdf'),
  /** Clés vides : la source est ignorée avec un avertissement. */
  FRANCE_TRAVAIL_CLIENT_ID: z.string().trim().default(''),
  FRANCE_TRAVAIL_CLIENT_SECRET: z.string().trim().default(''),
  ADZUNA_APP_ID: z.string().trim().default(''),
  ADZUNA_APP_KEY: z.string().trim().default(''),
  ADZUNA_COUNTRY: z
    .string()
    .regex(/^[a-z]{2}$/)
    .default('fr'),
  ARBEITNOW_ENABLED: z.stringbool().default(true),
  /** Une recherche par mot-clé chez France Travail et Adzuna ; dix au plus, pour ménager leurs quotas. */
  JOB_SEARCH_KEYWORDS: z
    .string()
    .transform((text) => text.split(',').flatMap((keyword) => keyword.trim() || []))
    .pipe(z.array(z.string()).min(1).max(10))
    .prefault('développeur'),
  /** 0 : aucune collecte automatique. */
  JOB_SYNC_INTERVAL_HOURS: z.coerce.number().int().min(0).max(168).default(4),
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
