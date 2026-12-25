import { Injectable, NotFoundException } from '@nestjs/common';
import { resumeDraftSchema, type ResumeImportView } from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { readResumePdf } from './resume-pdf-text.js';

/** Côté API : reçoit le CV et rend l'état de sa lecture, faite par le worker. */
@Injectable()
export class ResumeImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  /** Seul le texte sert à la lecture ; `keep` conserve le fichier. */
  async start(userId: string, file: Uint8Array): Promise<ResumeImportView> {
    const text = await readResumePdf(file);
    const { id, status } = await this.prisma.resumeImport.create({
      data: { userId, text },
    });
    await this.queues.requestResumeExtraction(id);
    return { id, status, failureReason: null, draft: null };
  }

  /** Remplace le CV importé. L'ancien fichier reste si une candidature l'utilise. */
  async keep(userId: string, fileName: string, file: Uint8Array): Promise<void> {
    await readResumePdf(file);
    await this.prisma.$transaction(async (tx) => {
      const { id } = await tx.resumeFile.create({
        data: { userId, fileName, content: new Uint8Array(file) },
        select: { id: true },
      });
      await tx.resumeFile.deleteMany({
        where: { userId, id: { not: id }, revisions: { none: {} } },
      });
    });
  }

  async file(userId: string): Promise<{ fileName: string; content: Uint8Array }> {
    const file = await this.prisma.resumeFile.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    if (!file) throw new NotFoundException('Aucun CV importé.');
    return file;
  }

  async get(userId: string, id: string): Promise<ResumeImportView> {
    const row = await this.prisma.resumeImport.findUnique({
      where: { id, userId },
      omit: { text: true },
    });
    if (!row) throw new NotFoundException('Import de CV introuvable ou expiré.');
    const { status, failureReason, draft } = row;
    return { id, status, failureReason, draft: resumeDraftSchema.nullable().parse(draft) };
  }
}
