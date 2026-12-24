import { expect, it } from 'vitest';
import { fetchPublicText, isPublicAddress } from './public-fetch.js';

it.each([
  '127.0.0.1',
  '10.1.2.3',
  '172.31.0.1',
  '192.168.1.1',
  '169.254.169.254',
  '0.0.0.0',
  '::1',
  '::ffff:127.0.0.1',
  'fd00::1',
  'fe80::1',
  '64:ff9b::7f00:1',
  '2002:7f00:1::',
])('tient %s pour une adresse interne', (address) => {
  expect(isPublicAddress(address)).toBe(false);
});

it.each(['1.1.1.1', '172.32.0.1', '2606:4700:4700::1111'])('admet %s', (address) => {
  expect(isPublicAddress(address)).toBe(true);
});

it.each(['http://127.0.0.1/', 'http://2130706433/', 'http://[::1]/', 'http://localhost/'])(
  'refuse %s avant toute connexion',
  async (url) => {
    await expect(fetchPublicText(url)).rejects.toThrow('Adresse refusée');
  },
);
