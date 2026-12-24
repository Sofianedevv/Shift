import { EventEmitter } from 'node:events';
import { request } from 'node:https';
import { Readable } from 'node:stream';
import { beforeEach, expect, it, vi } from 'vitest';
import { fetchPublicText } from './public-fetch.js';

vi.mock('node:https', () => ({ request: vi.fn() }));
const send = vi.mocked(request);

/** Programme la prochaine réponse HTTPS. */
function reply(statusCode: number, headers: Record<string, string> = {}, body = ''): void {
  send.mockImplementationOnce(((_url: URL, _options: object, onResponse: (r: unknown) => void) => {
    const end = () => {
      onResponse(Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers }));
    };
    return Object.assign(new EventEmitter(), { end });
  }) as unknown as typeof request);
}

beforeEach(() => {
  send.mockReset();
});

it.each([
  [429, true],
  [503, true],
  [404, false],
])('le statut %i est retentable : %s', async (status, retryable) => {
  reply(status);
  await expect(fetchPublicText('https://exemple.fr')).rejects.toMatchObject({ retryable });
});

it('accepte 206, le statut d’une page de résultats partielle', async () => {
  reply(206, {}, '{}');
  expect(await fetchPublicText('https://exemple.fr')).toBe('{}');
});

it('ne transmet pas le jeton après une redirection', async () => {
  reply(302, { location: 'https://ailleurs.fr/' });
  reply(200);
  await fetchPublicText('https://exemple.fr', { headers: { authorization: 'Bearer jeton' } });
  expect(send.mock.calls[0]?.[1]).toMatchObject({ headers: { authorization: 'Bearer jeton' } });
  expect(send.mock.calls[1]?.[1]).not.toHaveProperty('headers.authorization');
});
