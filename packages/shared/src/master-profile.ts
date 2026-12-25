import { z } from 'zod';
import { contractTypeSchema, offerLanguageSchema, remoteModeSchema } from './job-offer.js';

const text = z.string().trim().min(1).max(300);
const longText = z.string().trim().min(1).max(2_000);
const httpUrl = z.url({ protocol: /^https?$/ });
// Sans point : le point sépare les niveaux d'un identifiant de source (`exp-2.achievement-1`, ADR-003).
const factId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'identifiant attendu : exp-1');
/** Année seule quand le mois n'est pas connu : il n'est jamais supposé. */
const date = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, 'date attendue : AAAA-MM, ou AAAA');

const period = { startDate: date, endDate: date.nullable() };

function endsAfterStart({
  startDate,
  endDate,
}: {
  startDate: string | null;
  endDate: string | null;
}): boolean {
  if (startDate === null || endDate === null) return true;
  // « 2021 » et « 2021-03 » ne se comparent que par leur année.
  const precision = Math.min(startDate.length, endDate.length);
  return endDate.slice(0, precision) >= startDate.slice(0, precision);
}
const periodError = { path: ['endDate'], message: 'la fin précède le début' };

function hasUniqueIds(facts: { id: string }[]): boolean {
  return new Set(facts.map((fact) => fact.id)).size === facts.length;
}

export const languageLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'NATIVE']);

const achievements = z
  .array(
    z.strictObject({
      id: factId,
      text: longText,
      metrics: z
        .array(z.strictObject({ label: text, value: z.number(), unit: text.nullable() }))
        .max(20),
    }),
  )
  .max(50)
  .refine(hasUniqueIds, 'identifiants de réalisation en double');

const stack = z.array(text).max(100);

export const masterProfileSchema = z
  .strictObject({
    contact: z.strictObject({
      fullName: text,
      email: z.email(),
      phone: text.nullable(),
      location: text.nullable(),
      links: z.array(httpUrl).max(20),
    }),
    experiences: z
      .array(
        z
          .strictObject({
            id: factId,
            company: text,
            title: text,
            location: text.nullable(),
            ...period,
            achievements,
            stack,
          })
          .refine(endsAfterStart, periodError),
      )
      .max(100),
    projects: z
      .array(
        z.strictObject({
          id: factId,
          name: text,
          description: longText,
          url: httpUrl.nullable(),
          achievements,
          stack,
        }),
      )
      .max(100),
    skills: z.array(z.strictObject({ id: factId, name: text })).max(200),
    education: z
      .array(
        z
          .strictObject({
            id: factId,
            school: text,
            degree: text,
            /** Nul si seule la date d'obtention est connue. */
            startDate: date.nullable(),
            endDate: date.nullable(),
          })
          .refine(endsAfterStart, periodError),
      )
      .max(50),
    languages: z
      .array(
        z.strictObject({
          id: factId,
          name: text,
          level: languageLevelSchema,
        }),
      )
      .max(50),
    /** Critères du pré-filtre et du score. Une liste vide n'écarte aucune offre. */
    searchCriteria: z.strictObject({
      contractTypes: z.array(contractTypeSchema.exclude(['UNKNOWN'])),
      remoteModes: z.array(remoteModeSchema.exclude(['UNKNOWN'])),
      locations: z.array(text).max(50),
      // Valeurs par défaut : des versions déjà enregistrées n'ont pas ces champs.
      languages: z.array(offerLanguageSchema).default([]),
      /** Ne sert qu'au score ; vide, les intitulés des expériences le remplacent. */
      targetTitles: z.array(text).max(20).default([]),
      excludedTitleKeywords: z.array(text).max(50),
    }),
  })
  .refine(
    (profile) =>
      hasUniqueIds([
        ...profile.experiences,
        ...profile.projects,
        ...profile.skills,
        ...profile.education,
        ...profile.languages,
      ]),
    'chaque fait doit avoir un identifiant unique dans tout le profil',
  );

export type MasterProfile = z.infer<typeof masterProfileSchema>;

export const createProfileSchema = z.strictObject({
  email: z.email().toLowerCase(),
  profile: masterProfileSchema,
});

export type CreateProfile = z.infer<typeof createProfileSchema>;

export const findProfileSchema = createProfileSchema.pick({ email: true });

export type FindProfile = z.infer<typeof findProfileSchema>;

export const masterProfileViewSchema = z.strictObject({
  userId: z.uuid(),
  version: z.number(),
  profile: masterProfileSchema,
  /** CV importé, conservé tel quel ; nul si aucun ne l'a été. */
  resume: z.strictObject({ fileName: z.string(), importedAt: z.iso.datetime() }).nullable(),
});

export type MasterProfileView = z.infer<typeof masterProfileViewSchema>;
