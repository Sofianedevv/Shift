import type { Place } from '@shift/shared';

/** Découpe `FR.11.Paris` et ne propose que les régions et les villes du lieu choisi. */
export function placeOptions(places: Place[], place: string) {
  const parts = place.split('.');
  const country = parts[0] ?? '';
  const region = parts.length > 1 ? parts.slice(0, 2).join('.') : '';
  const city = parts.length > 2 ? place : '';
  const level = (depth: number, parent: string) =>
    Object.fromEntries(
      places
        .filter(({ id }) => {
          // Un nom de ville peut contenir un point : tout ce qui suit la région est la ville.
          const own = Math.min(id.split('.').length, 3);
          return own === depth && (parent === '' || id.startsWith(`${parent}.`));
        })
        .map(({ id, name }) => [id, name]),
    );
  return {
    country,
    region,
    city,
    countries: level(1, ''),
    regions: level(2, country),
    cities: level(3, region || country),
  };
}
