import { defineConfig, devices } from '@playwright/test';

process.loadEnvFile(`${import.meta.dirname}/../../.env`);

const API_PORT = '3201';
const WEB_URL = 'http://127.0.0.1:3200';

/** Même serveur que le développement, mais une base et un espace Redis à part. */
function isolated(name: 'DATABASE_URL' | 'REDIS_URL', path: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} manque dans .env.`);
  const url = new URL(value);
  url.pathname = path;
  return url.toString();
}

const env = {
  API_PORT,
  DATABASE_URL: isolated('DATABASE_URL', '/shift_e2e'),
  REDIS_URL: isolated('REDIS_URL', '/15'),
  // Ni appel payant ni collecte. Seul le test de préparation ouvre un faux modèle à cette adresse ;
  // le reste du temps elle refuse la connexion, et le score doit fonctionner sans embeddings.
  OPENAI_API_KEY: 'e2e',
  OPENAI_BASE_URL: 'http://127.0.0.1:3202/v1',
  JOB_SYNC_INTERVAL_HOURS: '0',
  WEB_ORIGIN: WEB_URL,
};

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: '.playwright',
  forbidOnly: true,
  // Chaque test a son propre compte ; seules les offres, dédoublonnées, sont communes.
  fullyParallel: true,
  workers: 4,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB_URL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      name: 'api',
      command: 'pnpm db:migrate && pnpm start',
      cwd: '../api',
      url: `http://127.0.0.1:${API_PORT}/health`,
      env,
    },
    {
      name: 'worker',
      command: 'pnpm start:worker',
      cwd: '../api',
      env,
      wait: { stdout: /Nest application context|successfully started|InstanceLoader/ },
    },
    {
      name: 'web',
      command: 'pnpm exec next start --hostname 127.0.0.1 --port 3200',
      url: `${WEB_URL}/login`,
      env: { API_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
