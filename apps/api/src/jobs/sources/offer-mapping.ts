import { offerContentSchema, type OfferContent } from '@shift/shared';
import type { FieldPaths } from '../../config/job-sources.js';
import type { SourcedOffer } from './job-source-adapter.js';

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
  if (/alternance|apprenti/i.test(text)) return 'APPRENTICESHIP';
  if (/\b(stage|intern|internship)\b/i.test(text)) return 'INTERNSHIP';
  if (/freelance|contractor|ind[ée]pendant/i.test(text)) return 'FREELANCE';
  if (/\bcdd\b|temporary|fixed.term/i.test(text)) return 'CDD';
  if (/\bcdi\b|permanent/i.test(text)) return 'CDI';
  return 'UNKNOWN';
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
    contractType: parseContractType(toText(read('contractType'))),
    applyUrl: toText(read('applyUrl')),
    applyEmail: toText(read('applyEmail')),
    descriptionRaw: toText(read('descriptionRaw')),
    stackTags: toList(read('stackTags')),
  });
  return result.success ? { ...result.data, externalId: toText(read('externalId')) } : null;
}
