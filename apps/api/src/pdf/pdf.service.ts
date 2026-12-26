import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import {
  type ApplicationContent,
  applicationContentSchema,
  type MasterProfile,
  masterProfileSchema,
  type ResumeDesign,
} from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { RunError } from '../queues/run-error.js';
import { executeRun, recoverRuns } from '../queues/run-lifecycle.js';
import { documentFileName } from './file-name.js';
import { renderLetterHtml } from './letter-template.js';
import { PdfRenderer } from './pdf-renderer.js';
import { ResumeEditor } from './resume-editor.js';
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
        revision: {
          include: {
            masterProfile: true,
            resumeFile: true,
            draft: { include: { jobOffer: true } },
          },
        },
      },
    });
    const profile = masterProfileSchema.parse(revision.masterProfile.content);
    const content = applicationContentSchema.parse(revision.content);
    const { pdf, pageCount, templateVersion, inputHash } =
      content.edits && revision.resumeFile
        ? await editImported(revision.resumeFile.content, profile, content.edits)
        : await this.compose(profile, content, revision.design);

    // Un dossier par révision : deux candidats peuvent viser le même poste.
    const offer = revision.draft.jobOffer;
    const fileName = documentFileName('CV', offer.company, offer.title);
    const path = `${revision.id}/${fileName}`;
    await mkdir(join(this.env.PDF_DIR, revision.id), { recursive: true });
    await writeFile(join(this.env.PDF_DIR, path), pdf);
    let letter = null;
    if (content.coverLetter) {
      const html = renderLetterHtml(profile, content.coverLetter, offer, revision.design);
      const letterFileName = documentFileName('Lettre', offer.company, offer.title);
      const printed = await this.renderer.print(html);
      await writeFile(join(this.env.PDF_DIR, revision.id, letterFileName), printed.pdf);
      letter = { letterFileName, letterInputHash: hash(html) };
    }
    await this.prisma.pdfRender.updateMany({
      where: { id, token },
      data: {
        status: 'SUCCEEDED',
        failureReason: null,
        fileName,
        path,
        pageCount,
        templateVersion,
        inputHash,
        ...letter,
      },
    });
  }

  private async compose(
    profile: MasterProfile,
    { resume }: ApplicationContent,
    design: ResumeDesign,
  ) {
    if (!resume) throw new RunError('Le contenu du CV manque.');
    const html = renderResumeHtml(profile, resume, design);
    const { pdf, pageCount } = await this.renderer.print(html);
    if (pageCount > MAX_PAGES) {
      throw new RunError(
        `Le CV occupe ${String(pageCount)} pages, pour ${String(MAX_PAGES)} au plus.`,
      );
    }
    return { pdf, pageCount, templateVersion: TEMPLATE_VERSION, inputHash: hash(html) };
  }
}

/** Le CV importé garde sa présentation, donc aussi son nombre de pages. */
async function editImported(
  file: Uint8Array,
  profile: MasterProfile,
  edits: NonNullable<ApplicationContent['edits']>,
) {
  const editor = await ResumeEditor.open(file, profile);
  try {
    return {
      pdf: editor.apply(edits),
      pageCount: editor.pageCount,
      templateVersion: null,
      inputHash: hash(JSON.stringify(edits)),
    };
  } finally {
    editor.close();
  }
}

function hash(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}
