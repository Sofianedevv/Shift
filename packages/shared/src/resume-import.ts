import { z } from 'zod';
import { runStatusSchema } from './job-offer.js';
import { languageLevelSchema } from './master-profile.js';

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

/** Nulle si la période est en cours ; vide si le CV ne la donne pas. */
const endDate = z.string().nullable();
const evidence = { achievements: z.array(z.string()), stack: z.array(z.string()) };

/** Lu dans un CV, donc parfois incomplet : un champ obligatoire peut y être vide. */
export const resumeDraftSchema = z.strictObject({
  contact: z.strictObject({
    fullName: z.string(),
    email: z.string(),
    phone: z.string().nullable(),
    location: z.string().nullable(),
    links: z.array(z.string()),
  }),
  experiences: z.array(
    z.strictObject({
      title: z.string(),
      company: z.string(),
      location: z.string().nullable(),
      startDate: z.string(),
      endDate,
      ...evidence,
    }),
  ),
  projects: z.array(
    z.strictObject({
      name: z.string(),
      description: z.string(),
      url: z.string().nullable(),
      ...evidence,
    }),
  ),
  skills: z.array(z.string()),
  education: z.array(
    z.strictObject({
      school: z.string(),
      degree: z.string(),
      startDate: z.string().nullable(),
      endDate,
    }),
  ),
  languages: z.array(z.strictObject({ name: z.string(), level: languageLevelSchema })),
  /** Points à vérifier, en phrases affichables. */
  notes: z.array(z.string()),
});

export type ResumeDraft = z.infer<typeof resumeDraftSchema>;

export const resumeImportViewSchema = z.strictObject({
  id: z.uuid(),
  status: runStatusSchema,
  failureReason: z.string().nullable(),
  /** Présent une fois la lecture réussie. */
  draft: resumeDraftSchema.nullable(),
});

export type ResumeImportView = z.infer<typeof resumeImportViewSchema>;
