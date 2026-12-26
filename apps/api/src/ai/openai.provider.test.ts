import { applicationContentSchema } from '@shift/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { parseEnv } from '../config/env.js';
import { OpenAiProvider } from './openai.provider.js';

function setup(status: number, body: unknown, key = 'cle-de-test') {
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(() =>
    Promise.resolve(Response.json(body, { status })),
  );
  vi.stubGlobal('fetch', fetch);
  const provider = new OpenAiProvider(
    parseEnv({
      DATABASE_URL: 'postgresql://u:p@127.0.0.1/shift',
      JWT_SECRET: 'x'.repeat(32),
      REDIS_URL: 'redis://127.0.0.1',
      OPENAI_API_KEY: key,
    }),
  );
  const generate = <T>(schema: z.ZodType<T>) =>
    provider.generate({ name: 'test', schema, instructions: 'consignes', input: 'données' });
  return { fetch, provider, generate };
}

function reply(text: string, status = 'completed') {
  const content = [{ type: 'output_text', text, annotations: [] }];
  return { object: 'response', status, output: [{ type: 'message', role: 'assistant', content }] };
}

const answer = z.strictObject({ ok: z.boolean() });

afterEach(() => {
  vi.unstubAllGlobals();
});

it('demande un schéma strict, sans conservation, et valide la réponse', async () => {
  const { fetch, generate } = setup(200, reply('{"ok":true}'));
  expect(await generate(answer)).toEqual({ ok: true });
  expect(JSON.parse(fetch.mock.lastCall?.[1].body ?? '')).toMatchObject({
    store: false,
    text: { format: { type: 'json_schema', strict: true } },
  });
});

it('produit un schéma accepté par le mode strict pour le CV et la lettre', async () => {
  const { fetch, generate } = setup(200, reply('{}'));
  await expect(generate(applicationContentSchema)).rejects.toThrow('inutilisable');
  const body = fetch.mock.lastCall?.[1].body ?? '';
  // `oneOf` et `allOf` n'existent pas dans le mode strict.
  expect(body).not.toMatch(/"(oneOf|allOf)"/);
});

it.each([
  ['une réponse coupée', reply('{"ok":', 'incomplete')],
  ['un refus', { ...reply(''), output: [] }],
])('refuse définitivement %s', async (_case, body) => {
  await expect(setup(200, body).generate(answer)).rejects.toMatchObject({ retryable: false });
});

it('ne cite pas une réponse illisible, qui peut contenir le CV', async () => {
  const failure = setup(200, reply('Camille Test')).generate(answer);
  await expect(failure).rejects.toMatchObject({
    name: 'RunError',
    message: expect.not.stringContaining('Camille') as unknown,
  });
});

it.each([
  [400, false, 'refusé'],
  [401, true, 'OPENAI_API_KEY'],
  [429, true, 'limite'],
  [404, true, 'indisponible'],
])('sur une erreur %i, nouvel essai possible : %s', async (status, retryable, hint) => {
  const { generate } = setup(status, { error: { message: 'CV de Camille refusé' } });
  const error: unknown = await generate(answer).catch((reason: unknown) => reason);
  expect(error).toMatchObject({ name: 'RunError', retryable });
  expect(String(error)).toContain(hint);
  expect(String(error)).not.toContain('Camille');
});

it('refuse un lot d’embeddings incomplet, qui serait redemandé sans fin', async () => {
  const { provider } = setup(200, { data: [] });
  await expect(provider.embed(['texte'])).rejects.toThrow('incomplet');
});

it('échoue sans appel quand la clé manque', async () => {
  const { fetch, provider } = setup(200, {}, '');
  await expect(provider.embed(['texte'])).rejects.toMatchObject({
    message: expect.stringContaining('OPENAI_API_KEY') as unknown,
    retryable: true,
  });
  expect(fetch).not.toHaveBeenCalled();
});
