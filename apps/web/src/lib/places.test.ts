import { expect, it } from 'vitest';
import { placeOptions } from './places';

const places = [
  { id: 'FR', name: 'France' },
  { id: 'FR.11', name: 'Île-de-France' },
  { id: 'FR.11.Paris', name: 'Paris' },
  { id: 'FR.84', name: 'Auvergne-Rhône-Alpes' },
  { id: 'FR.84.Lyon', name: 'Lyon' },
  { id: 'US', name: 'États-Unis' },
  { id: 'US.MO', name: 'Missouri' },
  { id: 'US.MO.St. Louis', name: 'St. Louis' },
];

it('propose tous les lieux tant qu’aucun n’est choisi', () => {
  const { country, countries, regions, cities } = placeOptions(places, '');
  expect(country).toBe('');
  expect(Object.keys(countries)).toEqual(['FR', 'US']);
  expect(Object.keys(regions)).toHaveLength(3);
  expect(Object.keys(cities)).toHaveLength(3);
});

it('limite les régions au pays et les villes à la région', () => {
  expect(placeOptions(places, 'FR')).toMatchObject({
    region: '',
    regions: { 'FR.11': 'Île-de-France', 'FR.84': 'Auvergne-Rhône-Alpes' },
    cities: { 'FR.11.Paris': 'Paris', 'FR.84.Lyon': 'Lyon' },
  });
  expect(placeOptions(places, 'FR.84').cities).toEqual({ 'FR.84.Lyon': 'Lyon' });
});

it('retrouve le pays et la région d’une ville, même si son nom contient un point', () => {
  expect(placeOptions(places, 'US.MO.St. Louis')).toMatchObject({
    country: 'US',
    region: 'US.MO',
    city: 'US.MO.St. Louis',
  });
});
