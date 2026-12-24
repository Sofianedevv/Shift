import { describe, expect, it } from 'vitest';
import { numbersIn, unsupportedIn } from './evidence.js';
import { termFor } from './lexicon.js';
import { mentions } from './terms.js';

describe('numbersIn', () => {
  it.each([
    ['1 200 clients', '1200'],
    ['1\u202f200 clients', '1200'],
    ['1,5 jour', '1.5'],
    ['20 k€', '20000'],
    ['20 000 €', '20000'],
    ['réduit de 40 %', '40%'],
    ['réduit de quarante pour cent', '40%'],
    ['cinq ans', '5'],
  ])('lit %s', (text, expected) => {
    expect([...numbersIn(text)]).toEqual([expected]);
  });

  it('ignore les chiffres d’un nom', () => {
    expect(numbersIn('ES2023, B2B et OAuth2').size).toBe(0);
  });
});

describe('mentions', () => {
  it('ne confond pas un nom court avec un mot', () => {
    expect(mentions('c’est R&D', 'C')).toBe(false);
    expect(mentions('C’est', 'C')).toBe(false);
    expect(mentions('R&D', 'R')).toBe(false);
    expect(mentions('Projets en C, R et Go.', 'C')).toBe(true);
    expect(mentions('Projets en C, R et Go.', 'Go')).toBe(true);
  });
});

describe('unsupportedIn', () => {
  const check = (text: string, ...sources: string[]) =>
    unsupportedIn(text, sources, [termFor('PostgreSQL'), termFor('Kafka')], { sameFact: true });

  it('accepte un synonyme connu', () => {
    expect(check('Migration vers Postgres', 'Base PostgreSQL migrée')).toEqual([]);
  });

  it('repère un nom inconnu du lexique par sa majuscule, même en tête s’il est technique', () => {
    expect(check('Déploiement avec Zorglub', 'Déploiement')).toHaveLength(1);
    expect(check('ZorgDB déployé', 'Déploiement')).toHaveLength(1);
    expect(check('Déploiement. Suivi des coûts', 'Déploiement')).toEqual([]);
  });

  it('lit séparément les noms joints par une barre', () => {
    expect(check('Interfaces TypeScript/React', 'React et TypeScript')).toEqual([]);
    expect(check('Interfaces React/Zorglub', 'React')).toHaveLength(1);
  });

  it('distingue 40 et 40 %', () => {
    expect(check('Gain de 40 %', '40 serveurs')).toEqual(['nombre 40% absent des sources citées']);
  });
});
