import { expect, it } from 'vitest';
import { loginHref, safeNext } from './auth-redirect';

it.each(['/queue', '/jobs?offer=1&q=a%26b', '/profile#contraintes'])('revient à %s', (path) => {
  const next = new URL(loginHref(path), 'http://interne').searchParams.get('next');
  expect(safeNext(next)).toBe(path);
});

it.each([
  undefined,
  ['/queue', '/jobs'],
  '',
  'queue',
  'https://pirate.example',
  'javascript:alert(1)',
  '//pirate.example',
  '/\\pirate.example',
  '/\t/pirate.example',
  '/.//pirate.example',
  '/..//pirate.example',
])('refuse %j', (value) => {
  expect(safeNext(value)).toBe('/');
});
