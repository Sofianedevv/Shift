import { z } from 'zod';

export const remoteModeSchema = z.enum(['ONSITE', 'HYBRID', 'REMOTE', 'UNKNOWN']);

export const contractTypeSchema = z.enum([
  'CDI',
  'CDD',
  'FREELANCE',
  'INTERNSHIP',
  'APPRENTICESHIP',
  'UNKNOWN',
]);

/** Langues que le pré-filtre sait reconnaître dans le texte d'une offre. */
export const offerLanguageSchema = z.enum(['fr', 'en', 'de', 'es']);

export type OfferLanguage = z.infer<typeof offerLanguageSchema>;

const shortText = z.string().trim().min(1).max(300);
const httpUrl = z.url({ protocol: /^https?$/ }).max(2_000);

export const offerContentSchema = z.strictObject({
  title: shortText,
  company: shortText.nullable().default(null),
  location: shortText.nullable().default(null),
  remoteMode: remoteModeSchema.default('UNKNOWN'),
  contractType: contractTypeSchema.default('UNKNOWN'),
  applyUrl: httpUrl.nullable().default(null),
  applyEmail: z.email().nullable().default(null),
  descriptionRaw: z.string().trim().min(1).max(80_000),
  stackTags: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
});

export type OfferContent = z.infer<typeof offerContentSchema>;

export const importOfferSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), offer: offerContentSchema }),
  z.strictObject({ type: z.literal('url'), url: httpUrl }),
]);

export type ImportOffer = z.infer<typeof importOfferSchema>;

export const startIngestionSchema = z.strictObject({ source: z.string().min(1).max(80) });

export type StartIngestion = z.infer<typeof startIngestionSchema>;

/** `created` vaut `false` quand l'offre était déjà connue. */
export type ImportedOffer = { type: 'offer'; offerId: string; created: boolean };

export type IngestionRunView = {
  type: 'ingestion';
  id: string;
  source: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  failureReason: string | null;
  createdCount: number;
  duplicateCount: number;
  rejectedCount: number;
};
