import { z } from 'zod';
import { applicationStatusSchema } from './application.js';
import { contractTypeSchema, httpUrlSchema, remoteModeSchema } from './job-offer.js';

/** Sans `status`, le feed masque les offres écartées par le pré-filtre. */
export const jobFilterSchema = z.strictObject({
  status: z
    .enum([...applicationStatusSchema.exclude(['ARCHIVED']).options, 'DISCARDED'])
    .optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  remote: remoteModeSchema.optional(),
  stack: z.string().trim().min(1).max(80).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

export type JobFilter = z.infer<typeof jobFilterSchema>;

export const listJobsSchema = jobFilterSchema.extend({ userId: z.uuid() });

export type ListJobs = z.infer<typeof listJobsSchema>;

const offerSummary = {
  id: z.uuid(),
  title: z.string(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  remoteMode: remoteModeSchema,
  contractType: contractTypeSchema,
  stackTags: z.array(z.string()),
  status: applicationStatusSchema,
};

const jobMatchSchema = z.strictObject({
  /** Nul si l'offre n'est pas parmi les plus proches du profil, ou pas encore notée. */
  score: z.number().nullable(),
  scoreFailure: z.string().nullable(),
  discarded: z.boolean(),
  justification: z.string(),
  matchedSkills: z.array(z.string()),
  gaps: z.array(z.string()),
});

export const jobFeedSchema = z.strictObject({
  items: z.array(z.strictObject({ ...offerSummary, match: jobMatchSchema })),
  total: z.number(),
  pageCount: z.number(),
  /** Offres que le pré-filtre n'a pas encore lues pour cette version du CV maître. */
  pendingCount: z.number(),
  /** Technologies présentes dans le feed, proposées comme filtre. */
  tags: z.array(z.string()),
});

export type JobFeed = z.infer<typeof jobFeedSchema>;

export const textSegmentSchema = z.strictObject({
  text: z.string(),
  mark: z.enum(['matched', 'missing']).nullable(),
});

export type TextSegment = z.infer<typeof textSegmentSchema>;

export const jobDetailSchema = z.strictObject({
  ...offerSummary,
  applyUrl: httpUrlSchema.nullable(),
  applyEmail: z.string().nullable(),
  match: jobMatchSchema.nullable(),
  paragraphs: z.array(z.strictObject({ id: z.string(), segments: z.array(textSegmentSchema) })),
  /** L'offre demande une lettre : elle sera rédigée sans que l'utilisateur la réclame. */
  asksForCoverLetter: z.boolean(),
  applicationId: z.uuid().nullable(),
});

export type JobDetail = z.infer<typeof jobDetailSchema>;
