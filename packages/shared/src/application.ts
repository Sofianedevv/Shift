import { z } from 'zod';
import { httpUrlSchema, runStatusSchema } from './job-offer.js';

const sentence = z.string().min(1).max(600);
const sourceIds = z.array(z.string().min(1).max(200)).min(1).max(10);
/** Texte sans maximum : une réalisation du profil peut être reprise telle quelle. */
const claims = z.array(z.strictObject({ text: z.string().min(1), sourceIds }));

/** Le modèle ne rend que des textes sourcés et des identifiants ; le gabarit remplit le reste (ADR-003). */
export const tailoredResumeSchema = z.strictObject({
  summary: claims.max(3),
  experiences: z
    .array(z.strictObject({ experienceId: z.string(), bullets: claims.max(100) }))
    .max(100),
  projects: z.array(z.strictObject({ projectId: z.string(), bullets: claims.max(100) })).max(100),
  skillIds: z.array(z.string()).max(200),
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

/** Réécritures sur place du CV importé, avec le texte qu'elles remplacent. */
const resumeEditsSchema = z.array(
  z.strictObject({
    zoneId: z.string(),
    kind: z.enum(['headline', 'summary', 'achievement', 'skills']),
    before: z.string(),
    text: z.string(),
    /** Vide pour des compétences seulement réordonnées. */
    sourceIds: z.array(z.string()),
  }),
);

/** `resume` pour un CV composé par Shift, `edits` pour le CV importé puis réécrit. */
export const applicationContentSchema = z.strictObject({
  resume: tailoredResumeSchema.nullable(),
  // Valeur par défaut : les révisions déjà enregistrées n'ont pas ce champ.
  edits: resumeEditsSchema.nullable().default(null),
  coverLetter: coverLetterSchema.nullable(),
});

export type ApplicationContent = z.infer<typeof applicationContentSchema>;

export const contentIssuesSchema = z.array(
  z.strictObject({ text: z.string(), reason: z.string() }),
);

/** Texte en cause et motif du refus. */
export type ContentIssue = z.infer<typeof contentIssuesSchema>[number];

/**
 * `OPTIMIZED` réécrit le CV importé en gardant sa présentation, `TAILORED` compose un autre CV dans le
 * gabarit de Shift, `IMPORTED` envoie le CV importé tel quel, sans génération ni lettre.
 */
export const resumeModeSchema = z.enum(['OPTIMIZED', 'TAILORED', 'IMPORTED']);

export type ResumeMode = z.infer<typeof resumeModeSchema>;

/** Présentation d'un CV composé par Shift et de sa lettre ; le contenu est le même. */
export const resumeDesignSchema = z.enum(['CLASSIC', 'MODERN', 'EDITORIAL']);

export type ResumeDesign = z.infer<typeof resumeDesignSchema>;

export const createApplicationSchema = z.strictObject({
  jobOfferId: z.uuid(),
  resume: resumeModeSchema.default('TAILORED'),
  design: resumeDesignSchema.default('CLASSIC'),
  /** `false` : la lettre n'est rédigée que si l'offre en demande une. */
  forceCoverLetter: z.boolean().default(false),
});

export type CreateApplication = z.infer<typeof createApplicationSchema>;

export const applicationStatusSchema = z.enum([
  'NEW',
  'PREPARING',
  'READY_TO_SEND',
  'SENT',
  'ARCHIVED',
]);

export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

/** L'utilisateur valide une révision précise, la marque envoyée, ou revient sur cet envoi (ADR-003). */
export const updateApplicationSchema = z.strictObject({
  status: applicationStatusSchema.extract(['READY_TO_SEND', 'SENT']),
  revisionId: z.uuid(),
});

export type UpdateApplication = z.infer<typeof updateApplicationSchema>;

/** `status` suit le traitement ; `verdict` dit si le contenu produit a passé les contrôles. */
export const applicationViewSchema = z.strictObject({
  id: z.uuid(),
  jobOfferId: z.uuid(),
  status: applicationStatusSchema,
  revision: z.strictObject({
    id: z.uuid(),
    status: runStatusSchema,
    failureReason: z.string().nullable(),
    verdict: z.enum(['ACCEPTED', 'REJECTED']).nullable(),
    resumeMode: resumeModeSchema,
    design: resumeDesignSchema,
    withCoverLetter: z.boolean(),
    content: applicationContentSchema.nullable(),
    /** Motifs du refus ; pour un contenu accepté, réécritures abandonnées au profit de l'original. */
    issues: contentIssuesSchema,
    /** Texte des faits et passages cités par `content` ; un identifiant inconnu en est absent. */
    sources: z.record(z.string(), z.string()),
    /** Titre et période des expériences et projets, lus dans le profil. */
    headings: z.record(z.string(), z.strictObject({ title: z.string(), period: z.string() })),
    pdf: z
      .strictObject({
        status: runStatusSchema,
        failureReason: z.string().nullable(),
        fileName: z.string().nullable(),
        pageCount: z.number().nullable(),
        letterFileName: z.string().nullable(),
      })
      .nullable(),
  }),
});

export type ApplicationView = z.infer<typeof applicationViewSchema>;

/** Dossiers validés par l'utilisateur, à envoyer ou déjà envoyés. */
export const applicationQueueSchema = z.array(
  z.strictObject({
    id: z.uuid(),
    status: applicationStatusSchema.extract(['READY_TO_SEND', 'SENT']),
    revisionId: z.uuid(),
    resumeMode: resumeModeSchema,
    offer: z.strictObject({
      id: z.uuid(),
      title: z.string(),
      company: z.string().nullable(),
      applyUrl: httpUrlSchema.nullable(),
      applyEmail: z.string().nullable(),
    }),
    pdf: z.strictObject({ fileName: z.string(), pageCount: z.number().nullable() }).nullable(),
    /** PDF de la lettre, s'il a été produit. */
    letterFileName: z.string().nullable(),
    email: z.strictObject({ subject: z.string(), body: z.string() }),
    answers: z.array(z.strictObject({ label: z.string(), value: z.string() })),
    /** L'offre réclame une lettre : le dossier peut en manquer, avec un CV envoyé tel quel. */
    asksForCoverLetter: z.boolean(),
    coverLetter: coverLetterSchema.nullable(),
  }),
);

export type QueuedApplication = z.infer<typeof applicationQueueSchema>[number];

/** Candidatures envoyées avec un dossier Shift ou déclarées par l'utilisateur, les plus récentes d'abord. */
export const sentApplicationsSchema = z.array(
  z.strictObject({
    offerId: z.uuid(),
    title: z.string(),
    company: z.string().nullable(),
    sentAt: z.iso.datetime(),
  }),
);

export type SentApplication = z.infer<typeof sentApplicationsSchema>[number];
