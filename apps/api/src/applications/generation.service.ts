import { Injectable } from '@nestjs/common';
import { type ApplicationContent, type MasterProfile, masterProfileSchema } from '@shift/shared';
import { LlmProvider } from '../ai/llm.provider.js';
import { PrismaService } from '../database/prisma.service.js';
import { ResumeEditor } from '../pdf/resume-editor.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { executeRun, recoverRuns } from '../queues/run-lifecycle.js';
import { type OfferSnapshot, offerSnapshotSchema } from './offer-snapshot.js';
import { OPTIMIZE_PROMPT_VERSION, optimizeResume } from './optimize-resume.js';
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
    const { masterProfile, resumeFile, ...revision } =
      await this.prisma.applicationRevision.findUniqueOrThrow({
        where: { id },
        include: { masterProfile: true, resumeFile: true },
      });
    const profile = masterProfileSchema.parse(masterProfile.content);
    const offer = offerSnapshotSchema.parse(revision.offerSnapshot);
    const { content, issues, accepted, promptVersion } =
      revision.resumeMode === 'OPTIMIZED' && resumeFile
        ? await this.optimize(resumeFile.content, profile, offer, revision.withCoverLetter)
        : await this.tailor(profile, offer, revision.withCoverLetter);

    // Un contenu refusé est conservé avec ses alertes, mais n'a jamais de PDF.
    const renderId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.applicationRevision.updateMany({
        where: { id, token },
        data: {
          status: 'SUCCEEDED',
          failureReason: null,
          verdict: accepted ? 'ACCEPTED' : 'REJECTED',
          content,
          issues,
          model: this.llm.model,
          promptVersion,
        },
      });
      if (count === 0 || !accepted) return null;
      return (await tx.pdfRender.create({ data: { revisionId: id } })).id;
    });
    if (renderId !== null) await this.queues.requestPdf(renderId);
  }

  private async tailor(profile: MasterProfile, offer: OfferSnapshot, withCoverLetter: boolean) {
    const { output, issues } = await tailorContent(this.llm, profile, offer, withCoverLetter);
    const content: ApplicationContent = { ...output, edits: null };
    return { content, issues, accepted: issues.length === 0, promptVersion: PROMPT_VERSION };
  }

  private async optimize(
    file: Uint8Array,
    profile: MasterProfile,
    offer: OfferSnapshot,
    withCoverLetter: boolean,
  ) {
    const editor = await ResumeEditor.open(file, profile);
    try {
      const result = await optimizeResume(this.llm, editor, profile, offer, withCoverLetter);
      return { ...result, promptVersion: OPTIMIZE_PROMPT_VERSION };
    } finally {
      editor.close();
    }
  }
}
