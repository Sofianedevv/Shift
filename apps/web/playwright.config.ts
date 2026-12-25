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
  // Aucun appel payant ni collecte : le score doit fonctionner sans eux.
  OPENAI_API_KEY: '',
  JOB_SYNC_INTERVAL_HOURS: '0',
};

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: '.playwright',
  forbidOnly: true,
  use: { ...devices['Desktop Chrome'], baseURL: WEB_URL, trace: 'retain-on-failure' },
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
      url: WEB_URL,
      env: { API_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
