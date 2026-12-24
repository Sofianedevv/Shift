import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { applicationContentSchema, masterProfileSchema } from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { RunError } from '../queues/run-error.js';
import { executeRun, recoverRuns } from '../queues/run-lifecycle.js';
import { resumeFileName } from './file-name.js';
import { PdfRenderer } from './pdf-renderer.js';
import { renderResumeHtml, TEMPLATE_VERSION } from './resume-template.js';

const MAX_PAGES = 2;

@Injectable()
export class PdfService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    private readonly renderer: PdfRenderer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  execute(id: string): Promise<void> {
    return executeRun(this.prisma.pdfRender, id, (token) => this.render(id, token));
  }

  async sweep(): Promise<void> {
    for (const id of await recoverRuns(this.prisma.pdfRender)) await this.queues.requestPdf(id);
  }

  private async render(id: string, token: string): Promise<void> {
    const { revision } = await this.prisma.pdfRender.findUniqueOrThrow({
      where: { id },
      include: {
        revision: { include: { masterProfile: true, draft: { include: { jobOffer: true } } } },
      },
    });
    const html = renderResumeHtml(
      masterProfileSchema.parse(revision.masterProfile.content),
      applicationContentSchema.parse(revision.content).resume,
    );
    const { pdf, pageCount } = await this.renderer.print(html);
    if (pageCount > MAX_PAGES) {
      throw new RunError(
        `Le CV occupe ${String(pageCount)} pages, pour ${String(MAX_PAGES)} au plus.`,
      );
    }

    // Un dossier par révision : deux candidats peuvent viser le même poste.
    const { company, title } = revision.draft.jobOffer;
    const fileName = resumeFileName(company, title);
    const path = `${revision.id}/${fileName}`;
    await mkdir(join(this.env.PDF_DIR, revision.id), { recursive: true });
    await writeFile(join(this.env.PDF_DIR, path), pdf);
    await this.prisma.pdfRender.updateMany({
      where: { id, token },
      data: {
        status: 'SUCCEEDED',
        failureReason: null,
        fileName,
        path,
        pageCount,
        templateVersion: TEMPLATE_VERSION,
        inputHash: createHash('sha256').update(html).digest('hex'),
      },
    });
  }
}
