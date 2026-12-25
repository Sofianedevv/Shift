import { Injectable } from '@nestjs/common';
import { type MasterProfile, masterProfileSchema, type MatchBreakdown } from '@shift/shared';
import { LlmProvider } from '../ai/llm.provider.js';
import { PrismaService } from '../database/prisma.service.js';
import { buildFacts } from '../facts/facts.js';
import { prefilter } from './prefilter.js';
import { type ScorableOffer, scoreMatch } from './score-match.js';

const BATCH_SIZE = 200;
const EMBEDDING_BATCH_SIZE = 32;
// shortcut: seul le début d'un texte très long compte dans son embedding (limite de 8 192 jetons) ;
// découper en passages si le classement en souffre.
const EMBEDDING_MAX_CHARS = 16_000;

function toVector(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

function offerText({ title, company, descriptionRaw, stackTags }: ScorableOffer): string {
  return [title, company ?? '', stackTags.join(', '), descriptionRaw].join('\n');
}

function scoreColumns(breakdown: MatchBreakdown) {
  const { matched, missing } = breakdown.breakdown.skills;
  return { score: breakdown.totalScore, matchedSkills: matched, gaps: missing, breakdown };
}

@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmProvider,
  ) {}

  /**
   * Pour la dernière version de chaque profil : pré-filtre et score, embeddings, puis score affiné
   * par la similarité. Ce qui manque en base est « à faire » : relancer ce calcul répare un oubli.
   */
  async matchPending(): Promise<void> {
    const rows = await this.prisma.masterProfile.findMany({
      distinct: ['userId'],
      orderBy: [{ userId: 'asc' }, { version: 'desc' }],
    });
    const profiles = rows.map(({ id, content }) => ({
      id,
      profile: masterProfileSchema.parse(content),
    }));
    // Toutes les offres sont notées d'abord : une panne du fournisseur ne doit pas bloquer le tri.
    for (const { id, profile } of profiles) await this.scorePending(id, profile);
    await this.embedOffers();
    for (const { id, profile } of profiles) {
      await this.embedProfile(id, profile);
      await this.refineScores(id, profile);
    }
  }

  private async scorePending(id: string, profile: MasterProfile): Promise<void> {
    for (;;) {
      const offers = await this.prisma.jobOffer.findMany({
        where: { matches: { none: { masterProfileId: id } } },
        take: BATCH_SIZE,
      });
      if (offers.length === 0) return;
      await this.prisma.jobMatch.createMany({
        data: offers.map((offer) => {
          const { passed, justification } = prefilter(profile, offer);
          return {
            masterProfileId: id,
            jobOfferId: offer.id,
            prefilterPassed: passed,
            justification,
            ...scoreColumns(scoreMatch(profile, offer, null, new Date())),
          };
        }),
        skipDuplicates: true,
      });
    }
  }

  /** Une offre écartée par tous les pré-filtres ne coûte aucun appel. */
  private async embedOffers(): Promise<void> {
    for (;;) {
      const missing = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT o."id" FROM "JobOffer" o
        WHERE o."embedding" IS NULL AND EXISTS (
          SELECT 1 FROM "JobMatch" m WHERE m."jobOfferId" = o."id" AND m."prefilterPassed"
        )
        LIMIT ${EMBEDDING_BATCH_SIZE}`;
      if (missing.length === 0) return;
      const offers = await this.prisma.jobOffer.findMany({
        where: { id: { in: missing.map(({ id }) => id) } },
      });
      const embeddings = await this.llm.embed(
        offers.map((offer) => offerText(offer).slice(0, EMBEDDING_MAX_CHARS)),
      );
      for (const [index, embedding] of embeddings.entries()) {
        await this.prisma.$executeRaw`
          UPDATE "JobOffer" SET "embedding" = ${toVector(embedding)}::vector
          WHERE "id" = ${offers[index]?.id}::uuid`;
      }
    }
  }

  private async embedProfile(id: string, profile: MasterProfile): Promise<void> {
    const missing = await this.prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM "MasterProfile" WHERE "id" = ${id}::uuid AND "embedding" IS NULL`;
    if (missing.length === 0) return;
    const text = [...buildFacts(profile).values()].join('\n').slice(0, EMBEDDING_MAX_CHARS);
    // Un profil sans aucun fait n'est proche de rien.
    if (text === '') return;
    const [embedding = []] = await this.llm.embed([text]);
    await this.prisma.$executeRaw`
      UPDATE "MasterProfile" SET "embedding" = ${toVector(embedding)}::vector
      WHERE "id" = ${id}::uuid`;
  }

  /** Reprend le score des offres dont la similarité avec le profil est devenue calculable. */
  private async refineScores(profileId: string, profile: MasterProfile): Promise<void> {
    for (;;) {
      const pending = await this.prisma.$queryRaw<
        { id: string; jobOfferId: string; similarity: number }[]
      >`
        SELECT m."id", m."jobOfferId", 1 - (o."embedding" <=> p."embedding") AS "similarity"
        FROM "JobMatch" m
        JOIN "JobOffer" o ON o."id" = m."jobOfferId"
        JOIN "MasterProfile" p ON p."id" = m."masterProfileId"
        WHERE p."id" = ${profileId}::uuid AND m."prefilterPassed" AND m."similarity" IS NULL
          AND o."embedding" IS NOT NULL AND p."embedding" IS NOT NULL
        LIMIT ${BATCH_SIZE}`;
      if (pending.length === 0) return;
      const offers = await this.prisma.jobOffer.findMany({
        where: { id: { in: pending.map(({ jobOfferId }) => jobOfferId) } },
      });
      const offerById = new Map(offers.map((offer) => [offer.id, offer]));
      await this.prisma.$transaction(
        pending.flatMap(({ id, jobOfferId, similarity }) => {
          const offer = offerById.get(jobOfferId);
          if (!offer) return [];
          const breakdown = scoreMatch(profile, offer, similarity, new Date());
          return this.prisma.jobMatch.update({
            where: { id },
            data: { similarity, ...scoreColumns(breakdown) },
          });
        }),
      );
    }
  }
}
