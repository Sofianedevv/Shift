import { z } from 'zod';

const sentence = z.string().min(1).max(600);
const sourceIds = z.array(z.string().min(1).max(200)).min(1).max(10);
const claims = z.array(z.strictObject({ text: sentence, sourceIds }));

/** Le modèle ne rend que des textes sourcés et des identifiants ; le gabarit remplit le reste (ADR-003). */
export const tailoredResumeSchema = z.strictObject({
  summary: claims.max(3),
  experiences: z
    .array(z.strictObject({ experienceId: z.string(), bullets: claims.min(1).max(8) }))
    .max(20),
  projects: z
    .array(z.strictObject({ projectId: z.string(), bullets: claims.min(1).max(5) }))
    .max(10),
  skillIds: z.array(z.string()).max(40),
});

export type TailoredResume = z.infer<typeof tailoredResumeSchema>;

/** Liste fermée : ces phrases n'ont pas de source, leur texte est donc imposé. */
const connectiveSchema = z.enum([
  'Madame, Monsieur,',
  'Je vous adresse ma candidature pour ce poste.',
  'Voici les éléments de mon parcours en lien avec vos besoins.',
  'J’aimerais échanger avec vous lors d’un entretien.',
  'Je me tiens à votre disposition pour un entretien.',
  'Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.',
]);

/** Une lettre est une suite de paragraphes, chacun composé de phrases typées. */
export const coverLetterSchema = z
  .array(
    z
      .array(
        z.discriminatedUnion('kind', [
          z.strictObject({ kind: z.literal('claim'), text: sentence, sourceIds }),
          z.strictObject({ kind: z.literal('offer'), text: sentence, sourceIds }),
          z.strictObject({ kind: z.literal('connective'), text: connectiveSchema }),
        ]),
      )
      .min(1)
      .max(8),
  )
  .min(1)
  .max(8);

export type CoverLetter = z.infer<typeof coverLetterSchema>;

export const applicationContentSchema = z.strictObject({
  resume: tailoredResumeSchema,
  coverLetter: coverLetterSchema.nullable(),
});

export type ApplicationContent = z.infer<typeof applicationContentSchema>;

export const contentIssuesSchema = z.array(
  z.strictObject({ text: z.string(), reason: z.string() }),
);

/** Texte en cause et motif du refus. */
export type ContentIssue = z.infer<typeof contentIssuesSchema>[number];

export const createApplicationSchema = z.strictObject({
  userId: z.uuid(),
  jobOfferId: z.uuid(),
  /** `false` : la lettre n'est rédigée que si l'offre en demande une. */
  forceCoverLetter: z.boolean().default(false),
});

export type CreateApplication = z.infer<typeof createApplicationSchema>;

type RunStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

/** `status` suit le traitement ; `verdict` dit si le contenu produit a passé les contrôles. */
export type ApplicationView = {
  id: string;
  jobOfferId: string;
  status: 'NEW' | 'PREPARING' | 'READY_TO_SEND' | 'SENT' | 'ARCHIVED';
  revision: {
    id: string;
    status: RunStatus;
    failureReason: string | null;
    verdict: 'ACCEPTED' | 'REJECTED' | null;
    content: ApplicationContent | null;
    issues: ContentIssue[];
    pdf: {
      status: RunStatus;
      failureReason: string | null;
      fileName: string | null;
      pageCount: number | null;
    } | null;
  };
};
