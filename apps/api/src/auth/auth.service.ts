import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import type { Login, Register, User } from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { AccessTokens } from './access-tokens.js';
import { REFRESH_TOKEN_SECONDS, type SessionTokens } from './session-cookies.js';

/** Des requêtes parallèles d'un même navigateur présentent le même jeton : ce n'est pas un vol. */
const REUSE_GRACE_MS = 30_000;

const PUBLIC = { id: true, email: true, fullName: true } as const;

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  /** Comparé quand le compte n'existe pas : le temps de réponse ne révèle pas les adresses connues. */
  private readonly decoy = hash(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: AccessTokens,
  ) {}

  async register({ fullName, email, password }: Register): Promise<User> {
    const passwordHash = await hash(password);
    try {
      return await this.prisma.user.create({
        data: { fullName, email, passwordHash },
        select: PUBLIC,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Un compte existe déjà avec cette adresse.');
      }
      throw error;
    }
  }

  async login({ email, password }: Login): Promise<User> {
    const found = await this.prisma.user.findUnique({
      where: { email },
      select: { ...PUBLIC, passwordHash: true },
    });
    const matches = await verify(found?.passwordHash ?? (await this.decoy), password);
    if (!found?.passwordHash || !matches) {
      throw new UnauthorizedException('Adresse e-mail ou mot de passe incorrect.');
    }
    return { id: found.id, email: found.email, fullName: found.fullName };
  }

  async me(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: PUBLIC });
    if (!user) throw new UnauthorizedException('Ce compte n’existe plus.');
    return user;
  }

  /** Nouvelle session ; efface au passage les jetons expirés de l'utilisateur. */
  async openSession(userId: string): Promise<SessionTokens> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId, expiresAt: { lt: new Date() } },
    });
    return this.issue(this.prisma, userId, randomUUID());
  }

  /** Échange un jeton contre le suivant. Un jeton déjà échangé, donc volé, ferme toute la session. */
  async refresh(token: string | null): Promise<SessionTokens | null> {
    if (token === null) return null;
    const tokenHash = digest(token);
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Cette écriture verrouille le jeton : un seul appel l'échange.
      const { count } = await tx.refreshToken.updateMany({
        where: { tokenHash, rotatedAt: null, expiresAt: { gt: now } },
        data: { rotatedAt: now },
      });
      const current = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (!current || current.expiresAt <= now) return null;
      const { familyId, rotatedAt, userId } = current;
      if (count === 0 && rotatedAt && now.getTime() - rotatedAt.getTime() > REUSE_GRACE_MS) {
        // Rendre `null`, et non lever une exception, qui annulerait cette révocation.
        await tx.refreshToken.deleteMany({ where: { familyId } });
        return null;
      }
      return this.issue(tx, userId, familyId);
    });
  }

  async closeSession(token: string | null): Promise<void> {
    if (token === null) return;
    const current = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: digest(token) },
      select: { familyId: true },
    });
    if (!current) return;
    await this.prisma.refreshToken.deleteMany({ where: { familyId: current.familyId } });
  }

  private async issue(
    db: Pick<PrismaService, 'refreshToken'>,
    userId: string,
    familyId: string,
  ): Promise<SessionTokens> {
    const refresh = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000);
    await db.refreshToken.create({
      data: { userId, familyId, tokenHash: digest(refresh), expiresAt },
    });
    return { access: await this.tokens.sign(userId), refresh };
  }
}
