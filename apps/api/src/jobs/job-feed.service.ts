import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type FeedStatus,
  type JobDetail,
  type JobFeed,
  type JobFilter,
  type JobOverview,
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
/** N'appartient à personne : avec `undefined`, Prisma rendrait les lignes de tous les utilisateurs. */
const NOBODY = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class JobFeedService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Offres jugées pour la dernière version du profil, les mieux notées d'abord. Sans profil, il n'y a
   * rien à noter : ce sont les offres publiques.
   */
  async list(userId: string | null, query: JobFilter): Promise<JobFeed> {
    const profileId = userId && (await this.latestProfileId(userId));
    if (!userId || !profileId) return this.publicList(query);
    const { page, place, ...filter } = query;
    // Lu avant les offres notées : si le worker finit entre-temps, la liste ne paraît pas vide et complète.
    const pendingCount = await this.prisma.jobOffer.count({
      where: { matches: { none: { masterProfileId: profileId } } },
    });
    const tagRows = await this.prisma.$queryRaw<{ tag: string }[]>`
      SELECT DISTINCT unnest(o."stackTags" || m."matchedSkills" || m."gaps") AS "tag"
      FROM "JobMatch" m JOIN "JobOffer" o ON o."id" = m."jobOfferId"
      WHERE m."masterProfileId" = ${profileId}::uuid
      ORDER BY "tag"`;
    const tags = tagRows.map(({ tag }) => tag);
    const locationsOf = async (matches: Prisma.JobMatchWhereInput): Promise<string[]> => {
      const rows = await this.prisma.jobOffer.groupBy({
        by: ['location'],
        where: { location: { not: null }, matches: { some: matches } },
      });
      return rows.flatMap(({ location }) => location ?? []);
    };
    const { places } = filterByPlace(
      await locationsOf(feedWhere(profileId, userId, filter, tags)),
      place,
    );
    const located: Prisma.JobMatchWhereInput = {};
    if (place !== undefined) {
      // Lieux de toutes les étapes : chacune est comptée.
      const { matching } = filterByPlace(await locationsOf({ masterProfileId: profileId }), place);
      located.jobOffer = { location: { in: matching } };
    }
    const whereOf = (status: FeedStatus): Prisma.JobMatchWhereInput => ({
      AND: [feedWhere(profileId, userId, { ...filter, status }, tags), located],
    });
    const count = (status: FeedStatus) => this.prisma.jobMatch.count({ where: whereOf(status) });
    const [NEW, TO_PREPARE, READY, SENT, DISCARDED, matches] = await Promise.all([
      count('NEW'),
      count('TO_PREPARE'),
      count('READY'),
      count('SENT'),
      count('DISCARDED'),
      this.prisma.jobMatch.findMany({
        where: whereOf(filter.status),
        orderBy: [{ score: 'desc' }, { jobOffer: { createdAt: 'desc' } }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          jobOffer: {
            omit: { descriptionRaw: true },
            include: {
              drafts: {
                where: { userId },
                select: {
                  status: true,
                  revisions: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                    select: {
                      status: true,
                      failureReason: true,
                      verdict: true,
                      resumeMode: true,
                      pdf: { select: { status: true, failureReason: true } },
                    },
                  },
                },
              },
              triages: { where: { userId }, select: { decision: true } },
            },
          },
        },
      }),
    ]);
    const counts = { NEW, TO_PREPARE, READY, SENT, DISCARDED };
    const total = counts[filter.status];
    return {
      items: matches.map(({ jobOffer, ...match }) => ({
        ...toSummary(jobOffer),
        status: jobOffer.drafts[0]?.status ?? 'NEW',
        triage: jobOffer.triages[0]?.decision ?? null,
        match: toMatchView(match),
        revision: jobOffer.drafts[0]?.revisions[0] ?? null,
      })),
      total,
      counts,
      pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      pendingCount,
      tags,
      places,
    };
  }

  /** Toutes les offres, les plus récentes d'abord. L'étape et le score demandés sont sans objet. */
  private async publicList({ page, place, ...filter }: JobFilter): Promise<JobFeed> {
    const tagRows = await this.prisma.$queryRaw<{ tag: string }[]>`
      SELECT DISTINCT unnest("stackTags") AS "tag" FROM "JobOffer" ORDER BY "tag"`;
    const tags = tagRows.map(({ tag }) => tag);
    const conditions = offerConditions(filter);
    if (filter.stack !== undefined) {
      conditions.push({ stackTags: { hasSome: spellingsOf(filter.stack, tags) } });
    }
    const locations = await this.prisma.jobOffer.groupBy({
      by: ['location'],
      where: { location: { not: null }, AND: conditions },
    });
    const { places, matching } = filterByPlace(
      locations.flatMap(({ location }) => location ?? []),
      place,
    );
    if (place !== undefined) conditions.push({ location: { in: matching } });
    const where: Prisma.JobOfferWhereInput = { AND: conditions };
    const [total, offers] = await Promise.all([
      this.prisma.jobOffer.count({ where }),
      this.prisma.jobOffer.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        omit: { descriptionRaw: true },
      }),
    ]);
    return {
      items: offers.map((offer) => ({
        ...toSummary(offer),
        status: 'NEW',
        triage: null,
        match: null,
        revision: null,
      })),
      total,
      counts: null,
      pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      pendingCount: 0,
      tags,
      places,
    };
  }

  async overview(userId: string): Promise<JobOverview> {
    const profileId = await this.latestProfileId(userId);
    if (!profileId) throw new NotFoundException('Profil introuvable.');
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

  /** Sans utilisateur, ou sans profil, l'offre seule : ni score, ni tri, ni dossier. */
  async detail(viewer: string | null, id: string): Promise<JobDetail> {
    const userId = viewer ?? NOBODY;
    const profileId = (await this.latestProfileId(userId)) ?? NOBODY;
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
  async triage(userId: string, jobOfferId: string, { decision }: TriageOffer): Promise<void> {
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

  private async latestProfileId(userId: string): Promise<string | null> {
    const profile = await this.prisma.masterProfile.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
      select: { id: true },
    });
    return profile?.id ?? null;
  }
}

/** Critères qui ne dépendent que de l'offre. */
function offerConditions({
  q,
  remote,
  contract,
}: Pick<JobFilter, 'q' | 'remote' | 'contract'>): Prisma.JobOfferWhereInput[] {
  const conditions: Prisma.JobOfferWhereInput[] = [];
  // shortcut: sensible aux accents, installer l'extension unaccent si des recherches échouent.
  for (const word of q?.split(/\s+/) ?? []) {
    const contains = { contains: word, mode: 'insensitive' } as const;
    conditions.push({ OR: [{ title: contains }, { company: contains }] });
  }
  if (remote !== undefined) conditions.push({ remoteMode: remote });
  if (contract !== undefined) conditions.push({ contractType: contract });
  return conditions;
}

const spellingsOf = (stack: string, tags: string[]) =>
  tags.filter((tag) => fold(tag) === fold(stack));

export function feedWhere(
  masterProfileId: string,
  userId: string,
  { status, minScore, stack, ...criteria }: Omit<JobFilter, 'page' | 'place'>,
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
  if (minScore !== undefined) conditions.push({ score: { gte: minScore } });
  conditions.push(...offerConditions(criteria).map((jobOffer) => ({ jobOffer })));
  if (stack !== undefined) {
    const spellings = spellingsOf(stack, tags);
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

type Summary = Omit<JobFeed['items'][number], 'status' | 'triage' | 'match' | 'revision'>;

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
