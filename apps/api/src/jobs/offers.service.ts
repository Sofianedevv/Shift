import { Injectable } from '@nestjs/common';
import type { ImportedOffer, OfferContent } from '@shift/shared';
import { PrismaService } from '../database/prisma.service.js';
import { dedupHash } from './dedup-hash.js';
import type { SourcedOffer } from './sources/job-source-adapter.js';
import { contractOf } from './sources/offer-mapping.js';

@Injectable()
export class OffersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Les contraintes uniques (`source` + `externalId`, puis `dedupHash`) écartent les doublons, même
   * entre deux collectes simultanées. Une offre connue n'est pas mise à jour.
   */
  async storeNew(source: string, offers: SourcedOffer[]): Promise<number> {
    const { count } = await this.prisma.jobOffer.createMany({
      data: offers.map((offer) => ({
        ...offer,
        contractType: contractOf(offer),
        source,
        dedupHash: dedupHash(offer),
      })),
      skipDuplicates: true,
    });
    return count;
  }

  async importText(offer: OfferContent): Promise<ImportedOffer> {
    const created = await this.storeNew('manual-text', [{ ...offer, externalId: null }]);
    const { id } = await this.prisma.jobOffer.findUniqueOrThrow({
      where: { dedupHash: dedupHash(offer) },
      select: { id: true },
    });
    return { type: 'offer', offerId: id, created: created === 1 };
  }
}
