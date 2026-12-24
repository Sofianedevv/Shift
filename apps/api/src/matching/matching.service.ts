import { Injectable } from '@nestjs/common';
import { masterProfileSchema } from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { prefilter } from './prefilter.js';

const BATCH_SIZE = 200;

@Injectable()
export class MatchingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Traite les offres sans résultat pour la dernière version de chaque profil. L'absence de
   * `JobMatch` tient lieu d'état « à faire » : relancer ce calcul est sans effet et répare un oubli.
   */
  async matchPending(): Promise<void> {
    const profiles = await this.prisma.masterProfile.findMany({
      distinct: ['userId'],
      orderBy: [{ userId: 'asc' }, { version: 'desc' }],
    });
    for (const { id, content } of profiles) {
      const profile = masterProfileSchema.parse(content);
      for (;;) {
        const offers = await this.prisma.jobOffer.findMany({
          where: { matches: { none: { masterProfileId: id } } },
          take: BATCH_SIZE,
        });
        if (offers.length === 0) break;
        await this.prisma.jobMatch.createMany({
          data: offers.map((offer) => {
            const { passed, justification, gaps } = prefilter(profile, offer);
            return {
              masterProfileId: id,
              jobOfferId: offer.id,
              prefilterPassed: passed,
              justification,
              gaps,
            };
          }),
          skipDuplicates: true,
        });
      }
    }
  }
}
