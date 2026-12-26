import { offerContentSchema, type OfferContent } from '@shift/shared';
import type { FieldPaths } from '../../config/job-sources.js';
import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, SourcedOffer } from './job-source-adapter.js';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bull: '•',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  ccedil: 'ç',
};

/** Décode un seul niveau ; une entité inconnue reste telle quelle. */
export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (entity, dec, hex, name) => {
    if (typeof name === 'string') return ENTITIES[name] ?? entity;
    const code = typeof dec === 'string' ? Number(dec) : Number.parseInt(String(hex), 16);
    // PostgreSQL refuse le caractère nul.
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

export function parseJson(text: string, sourceName: string): unknown {
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new IngestionError(`Réponse illisible de ${sourceName}.`, { cause });
  }
}

export function firstHttpUrl(...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    const url = offerContentSchema.shape.applyUrl.safeParse(candidate).data;
    if (url) return url;
  }
  return null;
}

/** Suit un chemin `a.b.c` ; un tableau rencontré en route est représenté par son premier élément. */
export function valueAt(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (Array.isArray(current)) current = current[0] as unknown;
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function toText(value: unknown): string | null {
  if (Array.isArray(value)) return toText(value[0]);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return value.trim() || null;
  // Une balise XML qui porte des attributs est lue comme un objet.
  return typeof value === 'object' && value !== null ? toText(valueAt(value, '#text')) : null;
}

function toList(value: unknown): string[] {
  const values = Array.isArray(value) ? value.map(toText) : (toText(value)?.split(',') ?? []);
  return values.flatMap((item) => item?.trim() || []);
}

export function parseRemoteMode(text: string | null): OfferContent['remoteMode'] {
  if (text === null) return 'UNKNOWN';
  if (/\b(no|not|non|pas|sans|aucun)\b/i.test(text)) return 'ONSITE';
  if (/hybrid|partiel/i.test(text)) return 'HYBRID';
  if (/remote|t[ée]l[ée]travail|telecommute|^true$/i.test(text)) return 'REMOTE';
  if (/on.?site|pr[ée]sentiel/i.test(text)) return 'ONSITE';
  return 'UNKNOWN';
}

/** « Temps plein » ne dit rien de la durée du contrat : il reste `UNKNOWN`. */
export function parseContractType(text: string | null): OfferContent['contractType'] {
  if (text === null) return 'UNKNOWN';
  if (/alternance|apprenti|\b(ausbildung|azubi)\b/i.test(text)) return 'APPRENTICESHIP';
  // « early-stage startup » n'est pas un stage.
  if (
    /(?<!(early|late|growth|seed)[ -])\b(stage|stagiaire|intern|internship)\b|praktik/i.test(text)
  ) {
    return 'INTERNSHIP';
  }
  if (/freelance|contractor|ind[ée]pendant/i.test(text)) return 'FREELANCE';
  if (/\bcdd\b|temporary|fixed.term|\bbefristet/i.test(text)) return 'CDD';
  if (/\bcdi\b|permanent|unbefristet/i.test(text)) return 'CDI';
  return 'UNKNOWN';
}

/** Contrat donné par la source, sinon par l'intitulé, sinon par un « CDI » sans équivoque du texte. */
export function contractOf({
  contractType,
  title,
  descriptionRaw,
}: Pick<OfferContent, 'contractType' | 'title' | 'descriptionRaw'>): OfferContent['contractType'] {
  if (contractType !== 'UNKNOWN') return contractType;
  const titled = parseContractType(title);
  if (titled !== 'UNKNOWN') return titled;
  const onlyCdi =
    /\bCDI\b/.test(descriptionRaw) && !/\b(cdd|stage|alternance|freelance)\b/i.test(descriptionRaw);
  return onlyCdi ? 'CDI' : 'UNKNOWN';
}

/** Rend `null` si l'élément ne forme pas une offre valide. */
export function mapOffer(item: unknown, fields: FieldPaths): SourcedOffer | null {
  const read = (field: keyof FieldPaths) => {
    const path = fields[field];
    return path === undefined ? undefined : valueAt(item, path);
  };
  const result = offerContentSchema.safeParse({
    title: toText(read('title')),
    company: toText(read('company')),
    location: toText(read('location')),
    remoteMode: parseRemoteMode(toText(read('remoteMode'))),
    // Une liste mêle niveau, durée et contrat : « Experienced », puis « fulltime permanent ».
    contractType:
      [read('contractType')]
        .flat()
        .map((label) => parseContractType(toText(label)))
        .find((contract) => contract !== 'UNKNOWN') ?? 'UNKNOWN',
    applyUrl: toText(read('applyUrl')),
    applyEmail: toText(read('applyEmail')),
    descriptionRaw: decodeEntities(toText(read('descriptionRaw')) ?? ''),
    stackTags: toList(read('stackTags')),
  });
  return result.success ? { ...result.data, externalId: toText(read('externalId')) } : null;
}

/** Écarte les éléments illisibles ; s'ils le sont tous, le format de la source a changé. */
export function mapOffers(
  sourceName: string,
  items: unknown[],
  toOffer: (item: unknown) => SourcedOffer | null,
): FetchedOffers {
  const offers = items.flatMap((item) => toOffer(item) ?? []);
  if (items.length > 0 && offers.length === 0) {
    throw new IngestionError(
      `Aucune offre lisible dans ${sourceName} : vérifier les chemins de champs.`,
    );
  }
  return { offers, rejectedCount: items.length - offers.length };
}

export function mergeOffers(results: FetchedOffers[]): FetchedOffers {
  return {
    offers: results.flatMap(({ offers }) => offers),
    rejectedCount: results.reduce((sum, { rejectedCount }) => sum + rejectedCount, 0),
  };
}
