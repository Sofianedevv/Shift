import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

const envFile = `${import.meta.dirname}/../../.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `generate` n'a pas besoin de base ; `migrate` échoue explicitement si l'URL est vide.
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
});
