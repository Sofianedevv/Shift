import { readFileSync } from 'node:fs';
import type { Place } from '@shift/shared';
import { mentions } from '../facts/terms.js';

type City = { region: string; name: string };
type Gazetteer = {
  countries: Map<string, string>;
  regions: Map<string, string[]>;
  cities: Map<string, City[]>;
  regionNames: Map<string, string>;
};

const LANGUAGES = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt'];
const COUNTRY_ALIASES = { fr: 'FR', uk: 'GB', 'great britain': 'GB', us: 'US', usa: 'US' };
const frenchCountries = new Intl.DisplayNames(['fr'], { type: 'region' });

/** Mots qui entourent un lieu sans le nommer : « Hybrid London », « Paris offices », « Lyon 03 ». */
const NOISE =
  /\b(remote|hybride?|teletravail|anywhere|in|all|toute|la|offices?|hq|jobs?|on ?site|greater|cedex|arrondissement|\d+(er|e|eme)?)\b/g;

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\bst\b/g, 'saint')
    .trim();
}

function addTo<T>(index: Map<string, T[]>, names: string[], value: T): void {
  for (const key of new Set(names.map(normalize))) {
    const values = index.get(key);
    if (values) values.push(value);
    else index.set(key, [value]);
  }
}

let loaded: Gazetteer | undefined;

/** Lu à la première recherche. */
function gazetteer(): Gazetteer {
  if (loaded) return loaded;
  const file = readFileSync(new URL('../../assets/places.tsv', import.meta.url), 'utf8');
  const [regionLines = [], cityLines = []] = file
    .trimEnd()
    .split('\n\n')
    .map((block) => block.split('\n').map((line) => line.split('\t')));
  const regions: Gazetteer['regions'] = new Map();
  const cities: Gazetteer['cities'] = new Map();
  const regionNames: Gazetteer['regionNames'] = new Map();
  for (const [code = '', ...names] of regionLines) {
    regionNames.set(code, names[0] ?? code);
    addTo(regions, names, code);
  }
  for (const [region = '', ...names] of cityLines) {
    addTo(cities, names, { region, name: names[0] ?? '' });
  }
  const countries: Gazetteer['countries'] = new Map(Object.entries(COUNTRY_ALIASES));
  // Singapour ou Monaco n'ont pas de région.
  const codes = new Set(
    [...regionLines, ...cityLines].flatMap(([code]) => (code ? code.slice(0, 2) : [])),
  );
  for (const language of LANGUAGES) {
    const names = new Intl.DisplayNames([language], { type: 'region' });
    for (const code of codes) countries.set(normalize(names.of(code) ?? code), code);
  }
  loaded = { countries, regions, cities, regionNames };
  return loaded;
}

const isIn = (id: string, parent: string) => id === parent || id.startsWith(`${parent}.`);

/**
 * Identifiants des lieux que nomme un texte libre, du plus précis connu : « UK - London » rend
 * `GB.ENG.Londres`. Un texte sans lieu reconnu (« Remote ») rend une liste vide.
 */
export function placesIn(location: string): string[] {
  const groups = location.split(/[;/|\n]|\s(?:or|ou|and|et|&)\s/i);
  return [...new Set(groups.flatMap(placesInGroup))];
}

/** Dans un groupe, un pays ou une région précise les villes voisines : « Paris, Texas ». */
function placesInGroup(group: string): string[] {
  const { countries, regions, cities, regionNames } = gazetteer();
  const areas: string[] = [];
  let found: City[][] = [];
  const narrow = (parent: string): boolean => {
    let narrowed = false;
    found = found.map((candidates) => {
      const inside = candidates.filter(({ region }) => isIn(region, parent));
      if (inside.length === 0) return candidates;
      narrowed = true;
      return inside;
    });
    return narrowed;
  };

  for (const part of group.split(/[,()]|\s[-–—]\s/)) {
    const full = normalize(part);
    const text = [full, full.replace(NOISE, ' ').replace(/ +/g, ' ').trim()].find(
      (name) => countries.has(name) || regions.has(name) || cities.has(name),
    );
    if (text === undefined) continue;
    const country = countries.get(text);
    if (country !== undefined) {
      if (!narrow(country)) areas.push(country);
      continue;
    }
    const known = regions.get(text) ?? [];
    if (known.some(narrow)) continue;
    const within = <T>(values: T[], codeOf: (value: T) => string): T[] => {
      const inside = values.filter((value) => areas.some((area) => isIn(codeOf(value), area)));
      return inside.length > 0 ? inside : values;
    };
    // Deux lettres sont une abréviation (« Toronto, ON »), pas une petite ville.
    const candidates = text.length > 2 ? within(cities.get(text) ?? [], (city) => city.region) : [];
    if (candidates.length > 0) found.push(candidates);
    // Après une ville, une région qui ne la contient pas est un homonyme : « Lille, Nord ».
    else if (found.length === 0) areas.push(...within(known, (code) => code).slice(0, 1));
  }

  const ids = found.flatMap(([city]) => {
    if (!city) return [];
    const { region, name } = city;
    return regionNames.has(region) ? `${region}.${name}` : region.slice(0, 2);
  });
  ids.push(...areas);
  return ids.filter((id) => !ids.some((other) => other !== id && isIn(other, id)));
}

/**
 * Situe le lieu d'une offre par rapport à un lieu voulu. `null` : l'offre ne nomme aucun lieu connu,
 * ou seulement une zone qui le contient (« France » pour Lyon).
 */
export function isLocatedIn(location: string, wanted: string): boolean | null {
  if (mentions(location, wanted)) return true;
  const offered = placesIn(location);
  const targets = placesIn(wanted);
  if (offered.some((id) => targets.some((target) => isIn(id, target)))) return true;
  const vague = offered.some((id) => targets.some((target) => isIn(target, id)));
  return offered.length === 0 || vague ? null : false;
}

/** `FR.11.Paris` → `FR`, `FR.11`, `FR.11.Paris`. */
function withParents(id: string): string[] {
  const [country = '', region, ...city] = id.split('.');
  if (region === undefined) return [country];
  return [country, `${country}.${region}`, ...(city.length > 0 ? [id] : [])];
}

function nameOf(id: string): string {
  const [country = '', region, ...city] = id.split('.');
  if (city.length > 0) return city.join('.');
  if (region !== undefined) return gazetteer().regionNames.get(id) ?? id;
  return /^[A-Z]{2}$/.test(country) ? (frenchCountries.of(country) ?? country) : country;
}

/** Lieux proposés comme filtre, et textes d'offres situés dans `place`. */
export function filterByPlace(
  locations: string[],
  place: string | undefined,
): { places: Place[]; matching: string[] } {
  const resolved = locations.map((location) => ({ location, ids: placesIn(location) }));
  // Le lieu choisi reste proposé même si les autres filtres n'y laissent aucune offre.
  const ids = new Set(
    [...resolved.flatMap((entry) => entry.ids), place ?? []].flat().flatMap(withParents),
  );
  return {
    places: [...ids]
      .map((id) => ({ id, name: nameOf(id) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    matching:
      place === undefined
        ? []
        : resolved
            .filter((entry) => entry.ids.some((id) => isIn(id, place)))
            .map(({ location }) => location),
  };
}
