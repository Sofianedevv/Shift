import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type CreateProfile,
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
} from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  async create({ email, profile }: CreateProfile): Promise<MasterProfileView> {
    const user = await this.prisma.user.create({
      data: { email, profiles: { create: { version: 1, content: profile } } },
    });
    await this.queues.requestMatching();
    return { userId: user.id, version: 1, profile, resume: null };
  }

  async get(userId: string): Promise<MasterProfileView> {
    const { version, content } = await this.latest(userId);
    return {
      userId,
      version,
      profile: masterProfileSchema.parse(content),
      resume: await this.resumeOf(userId),
    };
  }

  async findByEmail(email: string): Promise<MasterProfileView> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) throw new NotFoundException('Profil introuvable.');
    return this.get(user.id);
  }

  /** Ajoute une version. Deux modifications simultanées : la seconde est refusée (409). */
  async update(userId: string, profile: MasterProfile): Promise<MasterProfileView> {
    const version = (await this.latest(userId)).version + 1;
    await this.prisma.masterProfile.create({ data: { userId, version, content: profile } });
    await this.queues.requestMatching();
    return { userId, version, profile, resume: await this.resumeOf(userId) };
  }

  /** Efface l'utilisateur et toutes ses versions ; refusé (409) s'il a des candidatures. */
  async remove(userId: string): Promise<void> {
    await this.prisma.user.delete({ where: { id: userId } });
  }

  private async resumeOf(userId: string): Promise<MasterProfileView['resume']> {
    const file = await this.prisma.resumeFile.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { fileName: true, createdAt: true },
    });
    return file && { fileName: file.fileName, importedAt: file.createdAt.toISOString() };
  }

  private async latest(userId: string) {
    const latest = await this.prisma.masterProfile.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
    });
    if (!latest) throw new NotFoundException('Profil introuvable.');
    return latest;
  }
}
