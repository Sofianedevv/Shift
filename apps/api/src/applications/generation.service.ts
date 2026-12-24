import { Injectable } from '@nestjs/common';
import { masterProfileSchema } from '@shift/shared';
import { LlmProvider } from '../ai/llm.provider.js';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { executeRun, recoverRuns } from '../queues/run-lifecycle.js';
import { offerSnapshotSchema } from './offer-snapshot.js';
import { PROMPT_VERSION, tailorContent } from './tailor-content.js';

@Injectable()
export class GenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    private readonly llm: LlmProvider,
  ) {}

  execute(id: string): Promise<void> {
    return executeRun(this.prisma.applicationRevision, id, (token) => this.generate(id, token));
  }

  async sweep(): Promise<void> {
    for (const id of await recoverRuns(this.prisma.applicationRevision)) {
      await this.queues.requestGeneration(id);
    }
  }

  private async generate(id: string, token: string): Promise<void> {
    const revision = await this.prisma.applicationRevision.findUniqueOrThrow({
      where: { id },
      include: { masterProfile: true },
    });
    const { output, issues } = await tailorContent(
      this.llm,
      masterProfileSchema.parse(revision.masterProfile.content),
      offerSnapshotSchema.parse(revision.offerSnapshot),
      revision.withCoverLetter,
    );
    const accepted = issues.length === 0;

    // Un contenu refusé est conservé avec ses alertes, mais n'a jamais de PDF.
    const renderId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.applicationRevision.updateMany({
        where: { id, token },
        data: {
          status: 'SUCCEEDED',
          failureReason: null,
          verdict: accepted ? 'ACCEPTED' : 'REJECTED',
          content: output,
          issues,
          model: this.llm.model,
          promptVersion: PROMPT_VERSION,
        },
      });
      if (count === 0 || !accepted) return null;
      return (await tx.pdfRender.create({ data: { revisionId: id } })).id;
    });
    if (renderId !== null) await this.queues.requestPdf(renderId);
  }
}
