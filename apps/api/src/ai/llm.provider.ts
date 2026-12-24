import type { z } from 'zod';

export type GenerationRequest<T> = {
  /** Nom du schéma transmis au fournisseur. */
  name: string;
  schema: z.ZodType<T>;
  instructions: string;
  /** Données seulement : ce texte peut venir d'une offre, donc d'un inconnu. */
  input: string;
};

/** Jeton d'injection ; remplacé par un double dans les tests. */
export abstract class LlmProvider {
  abstract readonly model: string;
  abstract embed(texts: string[]): Promise<number[][]>;
  /** Rend une réponse conforme au schéma, ou lève une `RunError`. */
  abstract generate<T>(request: GenerationRequest<T>): Promise<T>;
}
