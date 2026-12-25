import { z } from 'zod';

export const runStatusSchema = z.enum(['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED']);

export const remoteModeSchema = z.enum(['ONSITE', 'HYBRID', 'REMOTE', 'UNKNOWN']);

/** Libellés affichés par le web et repris par l'API dans les motifs d'exclusion. */
export const REMOTE_LABELS: Record<z.infer<typeof remoteModeSchema>, string> = {
  REMOTE: 'Télétravail',
  HYBRID: 'Hybride',
  ONSITE: 'Sur site',
  UNKNOWN: 'Non précisé',
};

export const contractTypeSchema = z.enum([
  'CDI',
  'CDD',
  'FREELANCE',
  'INTERNSHIP',
  'APPRENTICESHIP',
  'UNKNOWN',
]);

export const CONTRACT_LABELS: Record<z.infer<typeof contractTypeSchema>, string> = {
  CDI: 'CDI',
  CDD: 'CDD',
  FREELANCE: 'Freelance',
  INTERNSHIP: 'Stage',
  APPRENTICESHIP: 'Alternance',
  UNKNOWN: 'Non précisé',
};

/** Langues que le pré-filtre sait reconnaître dans le texte d'une offre. */
export const offerLanguageSchema = z.enum(['fr', 'en', 'de', 'es']);

export type OfferLanguage = z.infer<typeof offerLanguageSchema>;

export const OFFER_LANGUAGE_LABELS: Record<OfferLanguage, string> = {
  fr: 'Français',
  en: 'Anglais',
  de: 'Allemand',
  es: 'Espagnol',
};

const shortText = z.string().trim().min(1).max(300);
export const httpUrlSchema = z.url({ protocol: /^https?$/ }).max(2_000);

export const offerContentSchema = z.strictObject({
  title: shortText,
  company: shortText.nullable().default(null),
  location: shortText.nullable().default(null),
  remoteMode: remoteModeSchema.default('UNKNOWN'),
  contractType: contractTypeSchema.default('UNKNOWN'),
  applyUrl: httpUrlSchema.nullable().default(null),
  applyEmail: z.email().nullable().default(null),
  descriptionRaw: z.string().trim().min(1).max(80_000),
  stackTags: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
});

export type OfferContent = z.infer<typeof offerContentSchema>;

export const importOfferSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), offer: offerContentSchema }),
  z.strictObject({ type: z.literal('url'), url: httpUrlSchema }),
]);

export type ImportOffer = z.infer<typeof importOfferSchema>;

export const startIngestionSchema = z.strictObject({ source: z.string().min(1).max(80) });

export type StartIngestion = z.infer<typeof startIngestionSchema>;

/** `created` vaut `false` quand l'offre était déjà connue. */
export const importedOfferSchema = z.strictObject({
  type: z.literal('offer'),
  offerId: z.uuid(),
  created: z.boolean(),
});

export type ImportedOffer = z.infer<typeof importedOfferSchema>;

export const ingestionRunViewSchema = z.strictObject({
  type: z.literal('ingestion'),
  id: z.uuid(),
  source: z.string(),
  status: runStatusSchema,
  failureReason: z.string().nullable(),
  createdCount: z.number(),
  duplicateCount: z.number(),
  rejectedCount: z.number(),
});

export type IngestionRunView = z.infer<typeof ingestionRunViewSchema>;

/** Bilan d'une collecte de toutes les sources actives. */
export const syncResultSchema = z.strictObject({
  /** Offres lues, y compris les éléments illisibles. */
  fetched: z.number(),
  inserted: z.number(),
  skippedDuplicates: z.number(),
  /** Source en échec → motif affichable. */
  errorsBySource: z.record(z.string(), z.string()),
});

export type SyncResult = z.infer<typeof syncResultSchema>;
