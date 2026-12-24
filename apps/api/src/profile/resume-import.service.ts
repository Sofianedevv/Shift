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

  /** Le fichier n'est pas conservé, seulement son texte. */
  async start(file: Uint8Array): Promise<ResumeImportView> {
    const text = await readResumePdf(file);
    const { id, status } = await this.prisma.resumeImport.create({ data: { text } });
    await this.queues.requestResumeExtraction(id);
    return { id, status, failureReason: null, draft: null };
  }

  async get(id: string): Promise<ResumeImportView> {
    const row = await this.prisma.resumeImport.findUnique({ where: { id }, omit: { text: true } });
    if (!row) throw new NotFoundException('Import de CV introuvable ou expiré.');
    const { status, failureReason, draft } = row;
    return { id, status, failureReason, draft: resumeDraftSchema.nullable().parse(draft) };
  }
}
