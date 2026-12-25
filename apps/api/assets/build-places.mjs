// Construit `places.tsv` à partir des fichiers GeoNames extraits dans un même dossier :
// cities1000.txt, admin1CodesASCII.txt et alternateNamesV2.txt
// (https://download.geonames.org/export/dump/, licence CC BY 4.0).
// Usage : node build-places.mjs <dossier>
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { URL } from 'node:url';

const LANGUAGES = new Set('fr en de es it nl pt pl cs sv da'.split(' '));
/** Pays où même les petites communes sont gardées ; ailleurs, au moins 15 000 habitants. */
const DETAILED = new Set('FR BE CH LU MC DE AT NL ES PT IT GB IE'.split(' '));
/** Pays distincts chez GeoNames, régions françaises pour qui cherche un emploi. */
const OVERSEAS = /^(GP|MQ|GF|RE|YT)\..*/;
/** « Valence », « Brest » : une ville de métropole passe avant un homonyme, sauf bien plus grand. */
const FRENCH_WEIGHT = 20;

const folder = process.argv[2];
if (folder === undefined) throw new Error('Usage : node build-places.mjs <dossier>');
const rows = (file) =>
  readFileSync(join(folder, file), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));

const regionCode = (code) => code.replace(OVERSEAS, 'FR.$1');

const weight = ({ code, size }) => (/^FR\.\d/.test(code) ? size * FRENCH_WEIGHT : size);

const regions = rows('admin1CodesASCII.txt')
  // GeoNames n'y décrit que les communes de Mayotte.
  .filter(([code]) => !code.startsWith('YT.'))
  .map(([code, name, , id]) => ({ code: regionCode(code), name, id }))
  .concat({ code: 'FR.YT', name: 'Mayotte', id: 'mayotte' });
const cities = rows('cities1000.txt')
  .filter(([, , , , , , , feature]) => !['PPLX', 'PPLH', 'PPLQ', 'PPLW'].includes(feature))
  .map((row) => ({
    id: row[0],
    name: row[1],
    code: regionCode(`${row[8]}.${row[10]}`),
    size: Number(row[14]),
  }))
  .filter(({ name }) => !/^Paris \d/.test(name))
  .filter(({ code, size }) => size >= (DETAILED.has(code.slice(0, 2)) ? 1_000 : 15_000))
  .sort((a, b) => weight(b) - weight(a));

const names = new Map([...regions, ...cities].map(({ id }) => [id, []]));
const lines = createInterface({ input: createReadStream(join(folder, 'alternateNamesV2.txt')) });
for await (const line of lines) {
  const [, id, language, name, preferred, , colloquial, historic] = line.split('\t');
  if (!LANGUAGES.has(language) || colloquial === '1' || historic === '1') continue;
  names.get(id)?.push({ language, name, preferred: preferred === '1' });
}

/** Une ligne par lieu : code de la région, nom affiché en français, autres noms. */
const toLine = ({ id, name, code }) => {
  const all = names.get(id);
  const french = all.filter(({ language }) => language === 'fr');
  // Entre plusieurs noms français, celui de GeoNames l'emporte s'il en fait partie.
  const shown = french.find(({ preferred }) => preferred) ??
    french.find((entry) => entry.name === name) ??
    french[0] ?? { name };
  const others = new Set([name, ...all.map((entry) => entry.name)]);
  others.delete(shown.name);
  return [code, shown.name.replace(/^Région /, ''), ...others].join('\t');
};
// Entre deux homonymes, la première ligne l'emporte.
const content = [...regions.map(toLine), '', ...cities.map(toLine), ''].join('\n');
writeFileSync(new URL('places.tsv', import.meta.url), content);
