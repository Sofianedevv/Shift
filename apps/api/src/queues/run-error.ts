/** Échec d'un traitement dont le message est affichable à l'utilisateur. */
export class RunError extends Error {
  override readonly name = 'RunError';
  readonly retryable: boolean;

  constructor(message: string, options: { retryable?: boolean } = {}) {
    super(message);
    this.retryable = options.retryable ?? false;
  }
}
