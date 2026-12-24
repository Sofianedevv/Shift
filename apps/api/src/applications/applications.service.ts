import {
  ConflictException,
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
} from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { prefilter } from '../matching/prefilter.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { asksForCoverLetter, snapshotOffer } from './offer-snapshot.js';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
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
      include: { draft: true, pdf: true },
    });
    if (!revision) throw new NotFoundException('Candidature introuvable.');
    const { draft, pdf } = revision;
    return {
      id: draft.id,
      jobOfferId: draft.jobOfferId,
      status: draft.status,
      revision: {
        id: revision.id,
        status: revision.status,
        failureReason: revision.failureReason,
        verdict: revision.verdict,
        content: applicationContentSchema.nullable().parse(revision.content),
        issues: contentIssuesSchema.parse(revision.issues),
        pdf: pdf && {
          status: pdf.status,
          failureReason: pdf.failureReason,
          fileName: pdf.fileName,
          pageCount: pdf.pageCount,
        },
      },
    };
  }
}
