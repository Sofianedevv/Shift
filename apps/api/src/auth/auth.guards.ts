import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AccessTokens } from './access-tokens.js';
import type { AuthenticatedRequest } from './user-id.js';

/** Reconnaît l'utilisateur s'il est connecté, et laisse passer les visiteurs. */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokens) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = await this.tokens.userIdOf(request);
    if (userId !== null) request.userId = userId;
    return true;
  }
}

/** Refuse les visiteurs (401). */
@Injectable()
export class JwtAuthGuard extends OptionalAuthGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    if (context.switchToHttp().getRequest<AuthenticatedRequest>().userId === undefined) {
      throw new UnauthorizedException('Connectez-vous pour continuer.');
    }
    return true;
  }
}
