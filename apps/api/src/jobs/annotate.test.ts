import { expect, it } from 'vitest';
import { annotate } from './annotate.js';

it('signale les compétences acquises et manquantes, synonymes compris', () => {
  expect(
    annotate('React Native, postgres et Go.', ['PostgreSQL', 'React'], ['React Native']),
  ).toEqual([
    { text: 'React Native', mark: 'missing' },
    { text: ', ', mark: null },
    { text: 'postgres', mark: 'matched' },
    { text: ' et Go.', mark: null },
  ]);
});

it('ne confond pas un nom court avec un mot élidé ou un autre langage', () => {
  const text = 'C’est du C++, pas du c';
  expect(annotate(text, ['C'], [])).toEqual([{ text, mark: null }]);
});

it('conserve le texte d’origine', () => {
  const text = 'Du C, du Java (pas de JavaScript), du C';
  const segments = annotate(text, ['C'], ['Java']);
  expect(segments.map((segment) => segment.text).join('')).toBe(text);
  expect(segments.filter(({ mark }) => mark !== null)).toHaveLength(3);
});
