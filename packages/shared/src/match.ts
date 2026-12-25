import { z } from 'zod';

const criterion = <const Max extends number>(max: Max) => ({
  score: z.number().int().min(0).max(max),
  max: z.literal(max),
});

export const matchLabelSchema = z.enum(['EXCELLENT', 'GOOD', 'PARTIAL', 'LOW']);

export type MatchLabel = z.infer<typeof matchLabelSchema>;

/**
 * Score de correspondance sur 100 : la somme des critères notés, rapportée à leur maximum. L'expérience
 * et le contrat valent `null` quand l'offre ne les précise pas.
 */
export const matchBreakdownSchema = z.strictObject({
  totalScore: z.number().int().min(0).max(100),
  label: matchLabelSchema,
  breakdown: z.strictObject({
    skills: z.strictObject({
      ...criterion(55),
      matched: z.array(z.string()),
      missing: z.array(z.string()),
    }),
    role: z.strictObject({ ...criterion(20), reason: z.string() }),
    experience: z.strictObject({
      ...criterion(15),
      score: criterion(15).score.nullable(),
      reason: z.string(),
    }),
    contract: z.strictObject({
      ...criterion(10),
      score: criterion(10).score.nullable(),
      reason: z.string(),
    }),
  }),
});

export type MatchBreakdown = z.infer<typeof matchBreakdownSchema>;

/**
 * Tri de l'utilisateur : une offre gardée est mise de côté, une offre passée quitte le feed. `APPLIED` :
 * l'utilisateur déclare avoir postulé lui-même, Shift n'envoie rien.
 */
export const triageDecisionSchema = z.enum(['KEPT', 'PASSED', 'APPLIED']);

export type TriageDecision = z.infer<typeof triageDecisionSchema>;

/** `null` annule le tri. */
export const triageOfferSchema = z.strictObject({
  userId: z.uuid(),
  decision: triageDecisionSchema.nullable(),
});

export type TriageOffer = z.infer<typeof triageOfferSchema>;
