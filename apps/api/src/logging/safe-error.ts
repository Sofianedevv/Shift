/**
 * Prisma recopie les arguments d'une requête, donc le contenu d'un CV, dans le message de ses
 * erreurs. On ne journalise alors que leur nom, leur code et leur pile.
 */
export function safeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: typeof error };
  const isPrismaError = error.name.startsWith('PrismaClient');
  return {
    name: error.name,
    ...('code' in error && { code: error.code }),
    ...(!isPrismaError && { message: error.message }),
    stack: error.stack?.split('\n').filter((line) => /^\s+at /.test(line)),
    ...(error.cause !== undefined && !isPrismaError && { cause: safeError(error.cause) }),
  };
}
