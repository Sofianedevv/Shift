import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type FeedStatus,
  type JobDetail,
  type JobFeed,
  type JobOverview,
  type ListJobs,
  matchBreakdownSchema,
  type TriageDecision,
  type TriageOffer,
} from '@shift/shared';
import { asksForCoverLetter, snapshotOffer } from '../applications/offer-snapshot.js';
import { PrismaService } from '../database/prisma.service.js';
import { fold } from '../facts/terms.js';
import type { JobMatch, Prisma } from '../generated/prisma/client.js';
import { annotate } from './annotate.js';
import { filterByPlace } from './places.js';

const PAGE_SIZE = 50;

@Injectable()
export class JobFeedService {
  constructor(private readonly prisma: PrismaService) {}

  /** Offres jugées pour la dernière version du profil, les mieux notées d'abord. */
  async list({ userId, page, place, ...filter }: ListJobs): Promise<JobFeed> {
    const profileId = await this.latestProfileId(userId);
    const tagRows = await this.prisma.$queryRaw<{ tag: string }[]>`
      SELECT DISTINCT unnest(o."stackTags" || m."matchedSkills" || m."gaps") AS "tag"
      FROM "JobMatch" m JOIN "JobOffer" o ON o."id" = m."jobOfferId"
      WHERE m."masterProfileId" = ${profileId}::uuid
      ORDER BY "tag"`;
    const tags = tagRows.map(({ tag }) => tag);
    const anywhere = feedWhere(profileId, userId, filter, tags);
    const locations = await this.prisma.jobOffer.groupBy({
      by: ['location'],
      where: { location: { not: null }, matches: { some: anywhere } },
    });
    const { places, matching } = filterByPlace(
      locations.flatMap(({ location }) => location ?? []),
      place,
    );
    const where: Prisma.JobMatchWhereInput =
      place === undefined
        ? anywhere
        : { AND: [anywhere, { jobOffer: { location: { in: matching } } }] };
    const [total, pendingCount, matches] = await Promise.all([
      this.prisma.jobMatch.count({ where }),
      this.prisma.jobOffer.count({ where: { matches: { none: { masterProfileId: profileId } } } }),
      this.prisma.jobMatch.findMany({
        where,
        orderBy: [{ score: 'desc' }, { jobOffer: { createdAt: 'desc' } }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          jobOffer: {
            omit: { descriptionRaw: true },
            include: {
              drafts: { where: { userId }, select: { status: true } },
              triages: { where: { userId }, select: { decision: true } },
            },
          },
        },
      }),
    ]);
    return {
      items: matches.map(({ jobOffer, ...match }) => ({
        ...toSummary(jobOffer),
        status: jobOffer.drafts[0]?.status ?? 'NEW',
        triage: jobOffer.triages[0]?.decision ?? null,
        match: toMatchView(match),
      })),
      total,
      pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      pendingCount,
      tags,
      places,
    };
  }

  async overview(userId: string): Promise<JobOverview> {
    const profileId = await this.latestProfileId(userId);
    const open = { userId, status: 'PREPARING' } as const;
    const [newOffers, readyApplications, openDrafts, latest, keptOffers, lastRun] =
      await Promise.all([
        this.prisma.jobMatch.count({ where: feedWhere(profileId, userId, { status: 'NEW' }, []) }),
        this.prisma.applicationDraft.count({ where: { userId, status: 'READY_TO_SEND' } }),
        this.prisma.applicationDraft.count({ where: open }),
        this.prisma.applicationDraft.findFirst({
          where: open,
          orderBy: { updatedAt: 'desc' },
          select: { jobOfferId: true },
        }),
        this.prisma.offerTriage.count({
          where: {
            userId,
            decision: 'KEPT',
            jobOffer: {
              drafts: { none: { userId } },
              matches: { some: { masterProfileId: profileId, prefilterPassed: true } },
            },
          },
        }),
        this.prisma.ingestionRun.findFirst({
          where: { url: null, status: 'SUCCEEDED' },
          orderBy: { updatedAt: 'desc' },
          select: { updatedAt: true },
        }),
      ]);
    return {
      newOffers,
      readyApplications,
      openDrafts,
      latestDraftOfferId: latest?.jobOfferId ?? null,
      keptOffers,
      lastSyncedAt: lastRun?.updatedAt.toISOString() ?? null,
    };
  }

  async detail(id: string, userId: string): Promise<JobDetail> {
    const profileId = await this.latestProfileId(userId);
    const offer = await this.prisma.jobOffer.findUnique({
      where: { id },
      include: {
        drafts: { where: { userId }, select: { id: true, status: true } },
        triages: { where: { userId }, select: { decision: true } },
        matches: { where: { masterProfileId: profileId } },
      },
    });
    if (!offer) throw new NotFoundException('Offre introuvable.');
    const draft = offer.drafts[0];
    const match = offer.matches[0] ?? null;
    const snapshot = snapshotOffer(offer);
    return {
      ...toSummary(offer),
      status: draft?.status ?? 'NEW',
      triage: offer.triages[0]?.decision ?? null,
      match: match && toMatchView(match),
      // Le premier paragraphe reprend l'intitulé, l'entreprise et le lieu, déjà affichés.
      paragraphs: snapshot.paragraphs.slice(1).map((paragraph) => ({
        id: paragraph.id,
        segments: annotate(paragraph.text, match?.matchedSkills ?? [], match?.gaps ?? []),
      })),
      asksForCoverLetter: asksForCoverLetter(snapshot),
      applicationId: draft?.id ?? null,
    };
  }

  /** Garde ou passe une offre, ou la déclare postulée ; `null` la remet à étudier. */
  async triage(jobOfferId: string, { userId, decision }: TriageOffer): Promise<void> {
    if (decision === null) {
      await this.prisma.offerTriage.deleteMany({ where: { userId, jobOfferId } });
      return;
    }
    await this.prisma.offerTriage.upsert({
      where: { userId_jobOfferId: { userId, jobOfferId } },
      create: { userId, jobOfferId, decision },
      update: { decision },
    });
  }

  private async latestProfileId(userId: string): Promise<string> {
    const profile = await this.prisma.masterProfile.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Profil introuvable.');
    return profile.id;
  }
}

export function feedWhere(
  masterProfileId: string,
  userId: string,
  { status, q, minScore, remote, contract, stack }: Omit<ListJobs, 'userId' | 'page' | 'place'>,
  tags: string[],
): Prisma.JobMatchWhereInput {
  // Un dossier commencé l'emporte sur le tri, et le tri sur le pré-filtre.
  const undrafted: Prisma.JobOfferWhereInput = { drafts: { none: { userId } } };
  const untouched: Prisma.JobOfferWhereInput = { ...undrafted, triages: { none: { userId } } };
  const triaged = (decision: TriageDecision): Prisma.JobMatchWhereInput => ({
    jobOffer: { ...undrafted, triages: { some: { userId, decision } } },
  });
  const drafted = (draft: 'PREPARING' | 'READY_TO_SEND' | 'SENT'): Prisma.JobMatchWhereInput => ({
    jobOffer: { drafts: { some: { userId, status: draft } } },
  });
  const byStatus: Record<FeedStatus, Prisma.JobMatchWhereInput> = {
    NEW: { prefilterPassed: true, jobOffer: untouched },
    TO_PREPARE: { OR: [triaged('KEPT'), drafted('PREPARING')] },
    READY: drafted('READY_TO_SEND'),
    SENT: { OR: [triaged('APPLIED'), drafted('SENT')] },
    DISCARDED: { OR: [triaged('PASSED'), { prefilterPassed: false, jobOffer: untouched }] },
  };

  const conditions: Prisma.JobMatchWhereInput[] = [byStatus[status]];
  // shortcut: sensible aux accents, installer l'extension unaccent si des recherches échouent.
  for (const word of q?.split(/\s+/) ?? []) {
    const contains = { contains: word, mode: 'insensitive' } as const;
    conditions.push({ jobOffer: { OR: [{ title: contains }, { company: contains }] } });
  }
  if (minScore !== undefined) conditions.push({ score: { gte: minScore } });
  if (remote !== undefined) conditions.push({ jobOffer: { remoteMode: remote } });
  if (contract !== undefined) conditions.push({ jobOffer: { contractType: contract } });
  if (stack !== undefined) {
    const spellings = tags.filter((tag) => fold(tag) === fold(stack));
    conditions.push({
      OR: [
        { jobOffer: { stackTags: { hasSome: spellings } } },
        { matchedSkills: { hasSome: spellings } },
        { gaps: { hasSome: spellings } },
      ],
    });
  }
  return { masterProfileId, AND: conditions };
}

type Summary = Omit<JobFeed['items'][number], 'status' | 'triage' | 'match'>;

function toSummary(offer: Summary): Summary {
  const { id, title, company, location, remoteMode, contractType, stackTags } = offer;
  const { applyUrl, applyEmail } = offer;
  return {
    id,
    title,
    company,
    location,
    remoteMode,
    contractType,
    stackTags,
    applyUrl,
    applyEmail,
  };
}

function toMatchView(match: JobMatch): NonNullable<JobDetail['match']> {
  const { breakdown, prefilterPassed, justification } = match;
  return {
    ...matchBreakdownSchema.parse(breakdown),
    discarded: !prefilterPassed,
    justification,
  };
}
