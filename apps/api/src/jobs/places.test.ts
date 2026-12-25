import { describe, expect, it } from 'vitest';
import { filterByPlace, isLocatedIn, placesIn } from './places.js';

describe('placesIn', () => {
  it.each([
    ['Paris', ['FR.11.Paris']],
    ['75 - Paris 12e Arrondissement', ['FR.11.Paris']],
    ['69 - LYON 03', ['FR.84.Lyon']],
    ['Paris HQ, Île de France', ['FR.11.Paris']],
    ['UK - London', ['GB.ENG.Londres']],
    ['Hybrid London', ['GB.ENG.Londres']],
    ['Japan, Tokyo', ['JP.40.Tokyo']],
    ['München, Bavaria, Germany', ['DE.02.Munich']],
    ['Anywhere in France, Belgium', ['FR', 'BE']],
    ['Paris, France; Lyon, France', ['FR.11.Paris', 'FR.84.Lyon']],
    ['London or Paris', ['GB.ENG.Londres', 'FR.11.Paris']],
    ['Singapore', ['SG']],
    ['Mayotte', ['FR.YT']],
  ])('lit « %s »', (location, expected) => {
    expect(placesIn(location)).toEqual(expected);
  });

  it.each([
    ['Valence', ['FR.84.Valence']],
    ['Valencia, Spain', ['ES.60.Valence']],
    ['Saint-Denis', ['FR.11.Saint-Denis']],
    ['Saint-Denis, La Réunion', ['FR.RE.Saint-Denis']],
    ['London, Ontario', ['CA.08.London']],
    ['Lille, Nord', ['FR.32.Lille']],
    ['Toronto, ON, Canada', ['CA.08.Toronto']],
  ])('départage les homonymes de « %s »', (location, expected) => {
    expect(placesIn(location)).toEqual(expected);
  });

  it('n’invente pas de lieu', () => {
    expect(placesIn('Remote')).toEqual([]);
    expect(placesIn('EDMO Manufacturing & Testing Facility')).toEqual([]);
  });
});

describe('filterByPlace', () => {
  const locations = ['Paris, France', 'Lyon', 'France', 'London', 'Remote'];

  it('propose chaque lieu avec sa région et son pays', () => {
    expect(filterByPlace(['Lyon'], undefined).places).toEqual([
      { id: 'FR.84', name: 'Auvergne-Rhône-Alpes' },
      { id: 'FR', name: 'France' },
      { id: 'FR.84.Lyon', name: 'Lyon' },
    ]);
  });

  it('retient les offres du pays, de la région ou de la ville', () => {
    expect(filterByPlace(locations, 'FR').matching).toEqual(['Paris, France', 'Lyon', 'France']);
    expect(filterByPlace(locations, 'FR.84').matching).toEqual(['Lyon']);
    expect(filterByPlace(locations, 'FR.11.Paris').matching).toEqual(['Paris, France']);
  });

  it('garde le lieu choisi dans la liste, même sans offre', () => {
    const { places, matching } = filterByPlace([], 'FR.84.Lyon');
    expect(places.map(({ name }) => name)).toEqual(['Auvergne-Rhône-Alpes', 'France', 'Lyon']);
    expect(matching).toEqual([]);
  });
});

it.each([
  ['London', 'Londres', true],
  ['69 - LYON 03', 'Lyon', true],
  ['Paris', 'France', true],
  ['Paris, France; Lyon, France', 'Lyon', true],
  ['Berlin', 'Lyon', false],
  ['Paris', 'Lyon', false],
  ['Anywhere in France', 'Lyon', null],
  ['Remote', 'Lyon', null],
])('situe « %s » par rapport à « %s » → %s', (location, wanted, expected) => {
  expect(isLocatedIn(location, wanted)).toBe(expected);
});
