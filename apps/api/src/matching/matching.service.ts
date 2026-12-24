import { Injectable, Logger } from '@nestjs/common';
import { type MasterProfile, masterProfileSchema } from '@shift/shared';
import { LlmProvider } from '../ai/llm.provider.js';
import { PrismaService } from '../database/prisma.service.js';
import { buildFacts } from '../facts/facts.js';
import { RunError } from '../queues/run-error.js';
import { prefilter } from './prefilter.js';
import { offerText, scoreOffer } from './score-offer.js';

const BATCH_SIZE = 200;
const EMBEDDING_BATCH_SIZE = 32;
// shortcut: seul le début d'un texte très long compte dans son embedding (limite de 8 192 jetons) ;
// découper en passages si le classement en souffre.
const EMBEDDING_MAX_CHARS = 16_000;
/** Seules les offres les plus proches de chaque profil sont soumises au modèle payant. */
const SHORTLIST_SIZE = 30;
/** Supérieur à la durée maximale d'un score : trois générations, délais et relance réseau compris. */
const CLAIM_EXPIRES_MS = 15 * 60_000;

function toVector(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmProvider,
  ) {}

  /**
   * Pour la dernière version de chaque profil : pré-filtre, embeddings, puis score des offres les
   * plus proches. Ce qui manque en base est « à faire » : relancer ce calcul répare un oubli.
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
    // Tous les pré-filtres d'abord : une panne du fournisseur ne doit pas les bloquer.
    for (const { id, profile } of profiles) await this.prefilterPending(id, profile);
    await this.embedOffers();
    for (const { id, profile } of profiles) {
      await this.embedProfile(id, profile);
      await this.scoreShortlist(id, profile);
    }
  }

  private async prefilterPending(id: string, profile: MasterProfile): Promise<void> {
    for (;;) {
      const offers = await this.prisma.jobOffer.findMany({
        where: { matches: { none: { masterProfileId: id } } },
        take: BATCH_SIZE,
      });
      if (offers.length === 0) return;
      await this.prisma.jobMatch.createMany({
        data: offers.map((offer) => {
          const { passed, justification, matchedSkills, gaps } = prefilter(profile, offer);
          return {
            masterProfileId: id,
            jobOfferId: offer.id,
            prefilterPassed: passed,
            justification,
            matchedSkills,
            gaps,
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

  private async scoreShortlist(profileId: string, profile: MasterProfile): Promise<void> {
    const shortlist = await this.prisma.$queryRaw<{ id: string; jobOfferId: string }[]>`
      SELECT "id", "jobOfferId" FROM (
        SELECT m."id", m."jobOfferId", m."score", m."failureReason"
        FROM "JobMatch" m
        JOIN "JobOffer" o ON o."id" = m."jobOfferId"
        JOIN "MasterProfile" p ON p."id" = m."masterProfileId"
        WHERE p."id" = ${profileId}::uuid AND m."prefilterPassed"
          AND o."embedding" IS NOT NULL AND p."embedding" IS NOT NULL
        ORDER BY o."embedding" <=> p."embedding"
        LIMIT ${SHORTLIST_SIZE}
      ) nearest
      WHERE "score" IS NULL AND "failureReason" IS NULL`;
    for (const { id, jobOfferId } of shortlist) await this.score(id, jobOfferId, profile);
  }

  private async score(id: string, jobOfferId: string, profile: MasterProfile): Promise<void> {
    const expired = new Date(Date.now() - CLAIM_EXPIRES_MS);
    const claimed = await this.prisma.jobMatch.updateMany({
      where: { id, score: null, OR: [{ claimedAt: null }, { claimedAt: { lt: expired } }] },
      data: { claimedAt: new Date() },
    });
    if (claimed.count === 0) return;
    try {
      const offer = await this.prisma.jobOffer.findUniqueOrThrow({ where: { id: jobOfferId } });
      const { score, matchedSkills, missingSkills, rationale } = await scoreOffer(
        this.llm,
        profile,
        offer,
      );
      await this.prisma.jobMatch.update({
        where: { id },
        data: { score, matchedSkills, gaps: missingSkills, justification: rationale },
      });
    } catch (err) {
      if (err instanceof RunError && !err.retryable) {
        this.logger.error({ err, matchId: id, msg: 'Score impossible' });
        await this.prisma.jobMatch.update({ where: { id }, data: { failureReason: err.message } });
        return;
      }
      await this.prisma.jobMatch.update({ where: { id }, data: { claimedAt: null } });
      throw err;
    }
  }
}
