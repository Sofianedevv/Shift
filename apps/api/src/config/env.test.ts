import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const required = {
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:5434/shift',
  REDIS_URL: 'redis://127.0.0.1:6380',
  JWT_SECRET: 'un-secret-de-test-assez-long-pour-hs256',
};

describe('parseEnv', () => {
  it('applique les valeurs par défaut et convertit les valeurs', () => {
    expect(parseEnv(required)).toEqual({
      ...required,
      API_HOST: '127.0.0.1',
      API_PORT: 3101,
      WEB_ORIGIN: 'http://127.0.0.1:3100',
      OPENAI_API_KEY: '',
      LLM_MODEL: 'gpt-6.2-sol',
      PDF_DIR: 'storage/pdf',
      FRANCE_TRAVAIL_CLIENT_ID: '',
      FRANCE_TRAVAIL_CLIENT_SECRET: '',
      ADZUNA_APP_ID: '',
      ADZUNA_APP_KEY: '',
      ADZUNA_COUNTRY: 'fr',
      ARBEITNOW_ENABLED: true,
      JOB_SEARCH_KEYWORDS: ['développeur'],
      JOB_SYNC_INTERVAL_HOURS: 4,
      JOB_SOURCES: [],
    });
    expect(parseEnv({ ...required, API_PORT: '4000' }).API_PORT).toBe(4000);
  });

  it.each(['', 'abc', '70000'])('refuse le port "%s" en nommant la variable', (port) => {
    expect(() => parseEnv({ ...required, API_PORT: port })).toThrow(/API_PORT/);
  });

  it('refuse une adresse d’écoute qui n’est pas une IP', () => {
    expect(() => parseEnv({ ...required, API_HOST: 'partout' })).toThrow(/API_HOST/);
  });

  it.each(['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET'])('exige %s', (name) => {
    expect(() => parseEnv({ ...required, [name]: undefined })).toThrow(new RegExp(name));
  });

  it('refuse un secret trop court', () => {
    expect(() => parseEnv({ ...required, JWT_SECRET: 'court' })).toThrow(/JWT_SECRET/);
  });

  it('complète une source RSS avec les chemins usuels', () => {
    const sources = [
      { name: 'flux', format: 'xml', url: 'https://exemple.fr/rss', fields: { company: 'author' } },
    ];
    expect(parseEnv({ ...required, JOB_SOURCES: JSON.stringify(sources) }).JOB_SOURCES).toEqual([
      expect.objectContaining({
        itemsPath: 'rss.channel.item',
        fields: expect.objectContaining({ title: 'title', company: 'author' }) as unknown,
      }),
    ]);
  });

  it.each([
    '{',
    '[{"name":"api","format":"json","url":"https://exemple.fr"}]',
    '[{"name":"manual-url","format":"xml","url":"https://exemple.fr"}]',
    '[{"name":"adzuna","format":"xml","url":"https://exemple.fr"}]',
  ])('refuse les sources %s', (sources) => {
    expect(() => parseEnv({ ...required, JOB_SOURCES: sources })).toThrow(/JOB_SOURCES/);
  });
});
