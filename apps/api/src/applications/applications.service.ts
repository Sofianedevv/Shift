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
  async create(request: CreateApplication): Promise<ApplicationView> {
    const { userId, jobOfferId, forceCoverLetter } = request;
    const [profile, offer] = await Promise.all([
      this.prisma.masterProfile.findFirst({ where: { userId }, orderBy: { version: 'desc' } }),
      this.prisma.jobOffer.findUnique({ where: { id: jobOfferId } }),
    ]);
    if (!profile) throw new NotFoundException('Profil introuvable.');
    if (!offer) throw new NotFoundException('Offre introuvable.');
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
      // Une nouvelle révision annule la validation de la précédente (ADR-003).
      await tx.applicationDraft.update({ where: { id: draft.id }, data: { status: 'PREPARING' } });
      return tx.applicationRevision.create({
        data: {
          draftId: draft.id,
          masterProfileId: profile.id,
          offerSnapshot,
          withCoverLetter: forceCoverLetter || asksForCoverLetter(offerSnapshot),
        },
      });
    });
    await this.queues.requestGeneration(revision.id);
    return this.get(revision.draftId);
  }

  /** Rend la candidature et sa dernière révision. */
  async get(id: string): Promise<ApplicationView> {
    const revision = await this.prisma.applicationRevision.findFirst({
      where: { draftId: id },
      orderBy: { createdAt: 'desc' },
      include: { draft: true, pdf: true, masterProfile: true },
    });
    if (!revision) throw new NotFoundException('Candidature introuvable.');
    const { draft, pdf } = revision;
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
        content,
        issues: contentIssuesSchema.parse(revision.issues),
        ...reviewContext(
          content,
          masterProfileSchema.parse(revision.masterProfile.content),
          offerSnapshotSchema.parse(revision.offerSnapshot),
        ),
        pdf: pdf && {
          status: pdf.status,
          failureReason: pdf.failureReason,
          fileName: pdf.fileName,
          pageCount: pdf.pageCount,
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
          include: { masterProfile: true, pdf: true },
        },
      },
    });
    return drafts.flatMap(({ id, status, jobOffer, revisions: [revision] }) => {
      if (!revision || (status !== 'READY_TO_SEND' && status !== 'SENT')) return [];
      const { pdf } = revision;
      const { title, company, applyUrl, applyEmail } = jobOffer;
      return {
        id,
        status,
        revisionId: revision.id,
        offer: { id: jobOffer.id, title, company, applyUrl, applyEmail },
        pdf: pdf?.fileName ? { fileName: pdf.fileName, pageCount: pdf.pageCount } : null,
        ...sendingKit(masterProfileSchema.parse(revision.masterProfile.content), jobOffer),
        coverLetter: applicationContentSchema.parse(revision.content).coverLetter,
      };
    });
  }

  /**
   * Valide (`READY_TO_SEND`) puis marque envoyée (`SENT`) une révision précise. Refusé si une autre
   * révision l'a remplacée, si les contrôles l'ont rejetée ou si son PDF manque (ADR-003).
   */
  async update(id: string, { status, revisionId }: UpdateApplication): Promise<ApplicationView> {
    await this.prisma.$transaction(async (tx) => {
      // Cette écriture verrouille la candidature, comme dans `create`.
      const { count } = await tx.applicationDraft.updateMany({
        where: { id, status: status === 'SENT' ? 'READY_TO_SEND' : 'PREPARING' },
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
      if (latest.verdict !== 'ACCEPTED' || latest.pdf?.status !== 'SUCCEEDED') {
        throw new ConflictException('Ce dossier n’a pas de PDF vérifié.');
      }
    });
    return this.get(id);
  }

  /** PDF de la dernière révision. */
  async pdf(id: string): Promise<{ fileName: string; file: Buffer }> {
    const revision = await this.prisma.applicationRevision.findFirst({
      where: { draftId: id },
      orderBy: { createdAt: 'desc' },
      include: { pdf: true },
    });
    const { fileName, path } = revision?.pdf ?? {};
    if (!fileName || !path) throw new NotFoundException('PDF introuvable.');
    return { fileName, file: await readFile(join(this.env.PDF_DIR, path)) };
  }
}
