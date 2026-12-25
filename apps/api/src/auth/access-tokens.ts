import type { IncomingMessage } from 'node:http';
import { Injectable } from '@nestjs/common';
import { JsonWebTokenError, JwtService } from '@nestjs/jwt';
import { ACCESS_COOKIE } from '@shift/shared';
import { z } from 'zod';
import { readCookie } from './session-cookies.js';

const payloadSchema = z.object({ sub: z.uuid() });

/** Jeton court et signé : un guard le vérifie sans lire la base. */
@Injectable()
export class AccessTokens {
  constructor(private readonly jwt: JwtService) {}

  sign(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId });
  }

  /** Utilisateur connecté, ou `null` si le jeton manque, a expiré ou n'est pas signé par nous. */
  async userIdOf(request: IncomingMessage): Promise<string | null> {
    const token = readCookie(request, ACCESS_COOKIE);
    if (token === null) return null;
    try {
      return payloadSchema.parse(await this.jwt.verifyAsync(token)).sub;
    } catch (error) {
      if (error instanceof JsonWebTokenError) return null;
      throw error;
    }
  }
}
