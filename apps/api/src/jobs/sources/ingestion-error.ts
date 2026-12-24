/** Échec dont le message est affichable à l'utilisateur. */
export class IngestionError extends Error {
  override readonly name = 'IngestionError';
  readonly retryable: boolean;

  constructor(message: string, options: { retryable?: boolean; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.retryable = options.retryable ?? false;
  }
}
