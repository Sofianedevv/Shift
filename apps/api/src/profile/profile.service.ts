import { Injectable, NotFoundException } from '@nestjs/common';
import { type MasterProfile, masterProfileSchema, type MasterProfileView } from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  async get(userId: string): Promise<MasterProfileView> {
    const latest = await this.latest(userId);
    if (!latest) throw new NotFoundException('Profil introuvable.');
    const { version, content } = latest;
    return {
      version,
      profile: masterProfileSchema.parse(content),
      resume: await this.resumeOf(userId),
    };
  }

  /** Ajoute une version, ou crée la première. De deux écritures simultanées, la seconde est refusée (409). */
  async save(userId: string, profile: MasterProfile): Promise<MasterProfileView> {
    const version = ((await this.latest(userId))?.version ?? 0) + 1;
    await this.prisma.masterProfile.create({ data: { userId, version, content: profile } });
    await this.queues.requestMatching();
    return { version, profile, resume: await this.resumeOf(userId) };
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

  private latest(userId: string) {
    return this.prisma.masterProfile.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
    });
  }
}
