/** Échec d'un traitement dont le message est affichable à l'utilisateur. */
export class RunError extends Error {
  override readonly name = 'RunError';
  readonly retryable: boolean;

  constructor(message: string, options: { retryable?: boolean } = {}) {
    super(message);
    this.retryable = options.retryable ?? false;
  }
}

/**
 * BullMQ conserve dans Redis le message d'un job en échec, et celui d'une erreur Prisma peut citer un
 * CV. L'erreur d'origine est à journaliser avant ce remplacement.
 */
export function storableError(error: unknown): RunError {
  if (error instanceof RunError) return error;
  return new RunError('Un problème technique est survenu. Réessayez dans un instant.', {
    retryable: true,
  });
}
