import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  applicationContentSchema,
  type ApplicationView,
  contentIssuesSchema,
  type CreateApplication,
  masterProfileSchema,
  type QueuedApplication,
  type SentApplication,
  type UpdateApplication,
} from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { prefilter } from '../matching/prefilter.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { asksForCoverLetter, offerSnapshotSchema, snapshotOffer } from './offer-snapshot.js';
import { reviewContext, sendingKit } from './review-context.js';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Ajoute une révision à la candidature de cette offre, créée au besoin. */
  async create(userId: string, request: CreateApplication): Promise<ApplicationView> {
    const { jobOfferId, resume, design, forceCoverLetter } = request;
    const [profile, offer, resumeFile] = await Promise.all([
      this.prisma.masterProfile.findFirst({ where: { userId }, orderBy: { version: 'desc' } }),
      this.prisma.jobOffer.findUnique({ where: { id: jobOfferId } }),
      resume !== 'TAILORED'
        ? this.prisma.resumeFile.findFirst({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            select: { id: true },
          })
        : null,
    ]);
    if (!profile) throw new NotFoundException('Profil introuvable.');
    if (!offer) throw new NotFoundException('Offre introuvable.');
    if (resume !== 'TAILORED' && !resumeFile) throw new NotFoundException('Aucun CV importé.');
    const { passed, justification } = prefilter(masterProfileSchema.parse(profile.content), offer);
    if (!passed) throw new UnprocessableEntityException(justification);
    const offerSnapshot = snapshotOffer(offer);

    const revision = await this.prisma.$transaction(async (tx) => {
      // Cette écriture verrouille la candidature : deux demandes simultanées ne paient qu'une fois.
      const draft = await tx.applicationDraft.upsert({
        where: { userId_jobOfferId: { userId, jobOfferId } },
        create: { userId, jobOfferId, status: 'PREPARING' },
        update: { updatedAt: new Date() },
      });
      if (draft.status === 'SENT') throw new ConflictException('Candidature déjà envoyée.');
      const active = await tx.applicationRevision.count({
        where: { draftId: draft.id, status: { in: ['PENDING', 'RUNNING'] } },
      });
      if (active > 0) throw new ConflictException('Une génération est déjà en cours.');
      // Une nouvelle révision annule la validation de la précédente. Choisir son propre CV vaut
      // validation : aucun texte généré n'est à relire (ADR-003).
      await tx.applicationDraft.update({
        where: { id: draft.id },
        data: { status: resume === 'IMPORTED' ? 'READY_TO_SEND' : 'PREPARING' },
      });
      return tx.applicationRevision.create({
        data: {
          draftId: draft.id,
          masterProfileId: profile.id,
          offerSnapshot,
          resumeMode: resume,
          design,
          resumeFileId: resumeFile?.id ?? null,
          ...(resume === 'IMPORTED'
            ? { status: 'SUCCEEDED', withCoverLetter: false }
            : { withCoverLetter: forceCoverLetter || asksForCoverLetter(offerSnapshot) }),
        },
      });
    });
    if (resume !== 'IMPORTED') await this.queues.requestGeneration(revision.id);
    return this.get(userId, revision.draftId);
  }

  /** Rend la candidature et sa dernière révision. */
  async get(userId: string, id: string): Promise<ApplicationView> {
    const revision = await this.prisma.applicationRevision.findFirst({
      where: { draftId: id, draft: { userId } },
      orderBy: { createdAt: 'desc' },
      include: {
        draft: true,
        pdf: true,
        masterProfile: true,
        resumeFile: { select: { fileName: true } },
      },
    });
    if (!revision) throw new NotFoundException('Candidature introuvable.');
    const { draft, pdf, resumeFile } = revision;
    const content = applicationContentSchema.nullable().parse(revision.content);
    return {
      id: draft.id,
      jobOfferId: draft.jobOfferId,
      status: draft.status,
      revision: {
        id: revision.id,
        status: revision.status,
        failureReason: revision.failureReason,
        verdict: revision.verdict,
        resumeMode: revision.resumeMode,
        design: revision.design,
        withCoverLetter: revision.withCoverLetter,
        content,
        issues: contentIssuesSchema.parse(revision.issues),
        ...reviewContext(
          content,
          masterProfileSchema.parse(revision.masterProfile.content),
          offerSnapshotSchema.parse(revision.offerSnapshot),
        ),
        pdf:
          revision.resumeMode === 'IMPORTED' && resumeFile
            ? {
                status: 'SUCCEEDED',
                failureReason: null,
                fileName: resumeFile.fileName,
                pageCount: null,
                letterFileName: null,
              }
            : pdf && {
                status: pdf.status,
                failureReason: pdf.failureReason,
                fileName: pdf.fileName,
                pageCount: pdf.pageCount,
                letterFileName: pdf.letterFileName,
              },
      },
    };
  }

  /** Dossiers validés, avec de quoi les envoyer ; les plus récents d'abord. */
  async queue(userId: string): Promise<QueuedApplication[]> {
    const drafts = await this.prisma.applicationDraft.findMany({
      where: { userId, status: { in: ['READY_TO_SEND', 'SENT'] } },
      orderBy: { updatedAt: 'desc' },
      include: {
        jobOffer: true,
        revisions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            masterProfile: true,
            pdf: true,
            resumeFile: { select: { fileName: true } },
          },
        },
      },
    });
    return drafts.flatMap(({ id, status, jobOffer, revisions: [revision] }) => {
      if (!revision || (status !== 'READY_TO_SEND' && status !== 'SENT')) return [];
      const { pdf, resumeFile } = revision;
      const fileName = revision.resumeMode === 'IMPORTED' ? resumeFile?.fileName : pdf?.fileName;
      const { title, company, applyUrl, applyEmail } = jobOffer;
      return {
        id,
        status,
        revisionId: revision.id,
        resumeMode: revision.resumeMode,
        offer: { id: jobOffer.id, title, company, applyUrl, applyEmail },
        pdf: fileName ? { fileName, pageCount: pdf?.pageCount ?? null } : null,
        letterFileName: pdf?.letterFileName ?? null,
        ...sendingKit(masterProfileSchema.parse(revision.masterProfile.content), jobOffer),
        asksForCoverLetter: asksForCoverLetter(offerSnapshotSchema.parse(revision.offerSnapshot)),
        coverLetter:
          applicationContentSchema.nullable().parse(revision.content)?.coverLetter ?? null,
      };
    });
  }

  /** Un dossier l'emporte sur une déclaration, comme dans `feedWhere`. */
  async sent(userId: string): Promise<SentApplication[]> {
    const select = {
      updatedAt: true,
      jobOffer: { select: { id: true, title: true, company: true } },
    } as const;
    const [drafts, declared] = await Promise.all([
      // Un dossier envoyé n'est plus modifié : sa dernière écriture est son envoi.
      this.prisma.applicationDraft.findMany({ where: { userId, status: 'SENT' }, select }),
      this.prisma.offerTriage.findMany({
        where: { userId, decision: 'APPLIED', jobOffer: { drafts: { none: { userId } } } },
        select,
      }),
    ]);
    return [...drafts, ...declared]
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map(({ updatedAt, jobOffer: { id, title, company } }) => ({
        offerId: id,
        title,
        company,
        sentAt: updatedAt.toISOString(),
      }));
  }

  /**
   * Valide (`READY_TO_SEND`) puis marque envoyée (`SENT`) une révision précise ; `READY_TO_SEND` annule
   * aussi un envoi noté par erreur. Refusé si une autre révision l'a remplacée, si les contrôles l'ont
   * rejetée ou si son PDF manque (ADR-003).
   */
  async update(
    userId: string,
    id: string,
    { status, revisionId }: UpdateApplication,
  ): Promise<ApplicationView> {
    await this.prisma.$transaction(async (tx) => {
      // Cette écriture verrouille la candidature, comme dans `create`.
      const { count } = await tx.applicationDraft.updateMany({
        where: {
          id,
          userId,
          status: { in: status === 'SENT' ? ['READY_TO_SEND'] : ['PREPARING', 'SENT'] },
        },
        data: { status },
      });
      if (count === 0) throw new ConflictException('Cette candidature a changé d’état.');
      const latest = await tx.applicationRevision.findFirst({
        where: { draftId: id },
        orderBy: { createdAt: 'desc' },
        include: { pdf: true },
      });
      if (latest?.id !== revisionId) {
        throw new ConflictException('Une révision plus récente existe : relisez-la.');
      }
      const checked = latest.verdict === 'ACCEPTED' && latest.pdf?.status === 'SUCCEEDED';
      if (latest.resumeMode !== 'IMPORTED' && !checked) {
        throw new ConflictException('Ce dossier n’a pas de PDF vérifié.');
      }
    });
    return this.get(userId, id);
  }

  /** PDF de la dernière révision. */
  async pdf(userId: string, id: string): Promise<{ fileName: string; file: Uint8Array }> {
    const revision = await this.prisma.applicationRevision.findFirst({
      where: { draftId: id, draft: { userId } },
      orderBy: { createdAt: 'desc' },
      include: { pdf: true, resumeFile: true },
    });
    if (revision?.resumeMode === 'IMPORTED' && revision.resumeFile) {
      return { fileName: revision.resumeFile.fileName, file: revision.resumeFile.content };
    }
    const { fileName, path } = revision?.pdf ?? {};
    if (!fileName || !path) throw new NotFoundException('PDF introuvable.');
    return { fileName, file: await readFile(join(this.env.PDF_DIR, path)) };
  }

  /** PDF de la lettre de la dernière révision. */
  async letter(userId: string, id: string): Promise<{ fileName: string; file: Uint8Array }> {
    const revision = await this.prisma.applicationRevision.findFirst({
      where: { draftId: id, draft: { userId } },
      orderBy: { createdAt: 'desc' },
      include: { pdf: true },
    });
    const fileName = revision?.pdf?.letterFileName;
    if (!fileName) throw new NotFoundException('Lettre introuvable.');
    return { fileName, file: await readFile(join(this.env.PDF_DIR, revision.id, fileName)) };
  }
}
