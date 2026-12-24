import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { generateChecked } from './generate-checked.js';

function setup(...replies: string[]) {
  const generate = vi.fn();
  for (const reply of replies) generate.mockResolvedValueOnce(reply);
  const run = () =>
    generateChecked(
      { generate },
      { name: 'test', schema: z.string(), instructions: '', input: 'données' },
      (text) => (text === 'vrai' ? [] : [{ text, reason: 'inventé' }]),
    );
  return { generate, run };
}

it('ne relance pas une réponse juste', async () => {
  const { generate, run } = setup('vrai');
  expect(await run()).toEqual({ output: 'vrai', issues: [] });
  expect(generate).toHaveBeenCalledTimes(1);
});

it('relance avec les erreurs, puis accepte la correction', async () => {
  const { generate, run } = setup('faux', 'vrai');
  expect((await run()).issues).toEqual([]);
  expect(generate.mock.lastCall?.[0]).toMatchObject({
    input: expect.stringMatching(/^données[^]*inventé/) as unknown,
  });
});

it('s’arrête après deux relances et rend ce qui reste faux', async () => {
  const { generate, run } = setup('faux 1', 'faux 2', 'faux 3', 'vrai');
  expect(await run()).toEqual({
    output: 'faux 3',
    issues: [{ text: 'faux 3', reason: 'inventé' }],
  });
  expect(generate).toHaveBeenCalledTimes(3);
});
