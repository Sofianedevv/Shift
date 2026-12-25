import type { IncomingMessage } from 'node:http';
import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';

/** `userId` est posé par `JwtAuthGuard` ou `OptionalAuthGuard`. */
export type AuthenticatedRequest = IncomingMessage & { userId?: string };

const userIdIn = (context: ExecutionContext) =>
  context.switchToHttp().getRequest<AuthenticatedRequest>().userId;

/**
 * Utilisateur connecté. Refuse la requête si le guard a été oublié : un identifiant `undefined`
 * lèverait le filtre des requêtes Prisma.
 */
export const UserId = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const userId = userIdIn(context);
  if (userId === undefined) throw new UnauthorizedException('Connectez-vous pour continuer.');
  return userId;
});

/** Utilisateur connecté, ou `null` pour un visiteur. */
export const OptionalUserId = createParamDecorator(
  (_: unknown, context: ExecutionContext): string | null => userIdIn(context) ?? null,
);
