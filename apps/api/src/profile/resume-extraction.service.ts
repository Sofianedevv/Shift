import { Injectable } from '@nestjs/common';
import { LlmProvider } from '../ai/llm.provider.js';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { executeRun, recoverRuns } from '../queues/run-lifecycle.js';
import { extractResume } from './extract-resume.js';

const RETENTION_MS = 60 * 60_000;

@Injectable()
export class ResumeExtractionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    private readonly llm: LlmProvider,
  ) {}

  execute(id: string): Promise<void> {
    return executeRun(this.prisma.resumeImport, id, async (token) => {
      const { text } = await this.prisma.resumeImport.findUniqueOrThrow({ where: { id } });
      const draft = await extractResume(this.llm, text);
      await this.prisma.resumeImport.updateMany({
        where: { id, token },
        data: { status: 'SUCCEEDED', failureReason: null, draft, text: '' },
      });
    });
  }

  /** Efface aussi les CV importés depuis plus d'une heure, lus ou non. */
  async sweep(): Promise<void> {
    await this.prisma.resumeImport.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - RETENTION_MS) } },
    });
    for (const id of await recoverRuns(this.prisma.resumeImport)) {
      await this.queues.requestResumeExtraction(id);
    }
  }
}
