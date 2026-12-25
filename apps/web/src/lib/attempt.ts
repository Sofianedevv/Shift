import { ApiError } from './api';

export type ActionState = { error: string } | null;

/** Une erreur de l'API s'affiche près du bouton ; toute autre remonte à la page d'erreur. */
export async function attempt(work: () => Promise<void>): Promise<ActionState> {
  try {
    await work();
    return null;
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}
