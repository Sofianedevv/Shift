import { z } from 'zod';
import { applicationStatusSchema, applicationViewSchema } from './application.js';
import {
  contractTypeSchema,
  httpUrlSchema,
  remoteModeSchema,
  runStatusSchema,
} from './job-offer.js';
import { matchBreakdownSchema, triageDecisionSchema } from './match.js';

/** Étape d'une offre pour l'utilisateur. Chaque offre jugée est à une seule étape. */
const feedStatusSchema = z.enum(['NEW', 'TO_PREPARE', 'READY', 'SENT', 'DISCARDED']);

export type FeedStatus = z.infer<typeof feedStatusSchema>;

export const jobFilterSchema = z.strictObject({
  status: feedStatusSchema.default('NEW'),
  /** Mots cherchés dans l'intitulé et l'entreprise. */
  q: z.string().trim().min(1).max(100).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  remote: remoteModeSchema.optional(),
  contract: contractTypeSchema.optional(),
  stack: z.string().trim().min(1).max(80).optional(),
  /** Identifiant d'un pays, d'une région ou d'une ville, pris dans `places` du feed. */
  place: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

export type JobFilter = z.infer<typeof jobFilterSchema>;

const offerSummary = {
  id: z.uuid(),
  title: z.string(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  remoteMode: remoteModeSchema,
  contractType: contractTypeSchema,
  stackTags: z.array(z.string()),
  applyUrl: httpUrlSchema.nullable(),
  applyEmail: z.string().nullable(),
  status: applicationStatusSchema,
  triage: triageDecisionSchema.nullable(),
};

const jobMatchSchema = matchBreakdownSchema.extend({
  discarded: z.boolean(),
  /** Motif du pré-filtre. */
  justification: z.string(),
});

/** Avancement de la dernière révision du dossier, sans son contenu. */
const feedRevisionSchema = applicationViewSchema.shape.revision
  .pick({ status: true, failureReason: true, verdict: true, resumeMode: true })
  .extend({
    pdf: z
      .strictObject({ status: runStatusSchema, failureReason: z.string().nullable() })
      .nullable(),
  });

export type FeedRevision = z.infer<typeof feedRevisionSchema>;

/** L'identifiant contient celui du parent : `FR`, puis `FR.11`, puis `FR.11.Paris`. */
const placeSchema = z.strictObject({ id: z.string(), name: z.string() });

export type Place = z.infer<typeof placeSchema>;

export const jobFeedSchema = z.strictObject({
  /** `match` est nul pour un visiteur, et tant que l'utilisateur n'a pas de profil. */
  items: z.array(
    z.strictObject({
      ...offerSummary,
      match: jobMatchSchema.nullable(),
      /** Nul sans dossier. */
      revision: feedRevisionSchema.nullable(),
    }),
  ),
  total: z.number(),
  /** Offres de chaque étape avec les mêmes filtres ; nul quand les offres n'ont pas d'étape. */
  counts: z.record(feedStatusSchema, z.number()).nullable(),
  pageCount: z.number(),
  /** Offres que le pré-filtre n'a pas encore lues pour cette version du profil. */
  pendingCount: z.number(),
  /** Technologies présentes dans le feed, proposées comme filtre. */
  tags: z.array(z.string()),
  /** Lieux des offres que les autres filtres retiennent, par ordre alphabétique. */
  places: z.array(placeSchema),
});

export type JobFeed = z.infer<typeof jobFeedSchema>;

/** Ce qui attend l'utilisateur : compteurs de la navigation et de l'accueil. */
export const jobOverviewSchema = z.strictObject({
  newOffers: z.number(),
  readyApplications: z.number(),
  /** Dossiers commencés, pas encore validés. */
  openDrafts: z.number(),
  /** Offre du dossier commencé modifié en dernier. */
  latestDraftOfferId: z.uuid().nullable(),
  /** Offres gardées que les critères acceptent toujours et qui n'ont pas de dossier. */
  keptOffers: z.number(),
  /** Fin de la dernière collecte réussie ; nul s'il n'y en a pas eu. */
  lastSyncedAt: z.iso.datetime().nullable(),
});

export type JobOverview = z.infer<typeof jobOverviewSchema>;

export const textSegmentSchema = z.strictObject({
  text: z.string(),
  mark: z.enum(['matched', 'missing']).nullable(),
});

export type TextSegment = z.infer<typeof textSegmentSchema>;

export const jobDetailSchema = z.strictObject({
  ...offerSummary,
  match: jobMatchSchema.nullable(),
  paragraphs: z.array(z.strictObject({ id: z.string(), segments: z.array(textSegmentSchema) })),
  /** L'offre demande une lettre : elle sera rédigée sans que l'utilisateur la réclame. */
  asksForCoverLetter: z.boolean(),
  applicationId: z.uuid().nullable(),
});

export type JobDetail = z.infer<typeof jobDetailSchema>;
