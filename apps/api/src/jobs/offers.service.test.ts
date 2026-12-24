import { offerContentSchema } from '@shift/shared';
import { expect, it } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { OffersService } from './offers.service.js';

type Row = { dedupHash: string; source: string; externalId: string | null };

/** Reproduit les deux contraintes uniques de `JobOffer`. */
function fakePrisma(): PrismaService {
  const rows: (Row & { id: string })[] = [];
  const jobOffer = {
    createMany: ({ data }: { data: Row[] }) => {
      const before = rows.length;
      for (const row of data) {
        const known = rows.some(
          (other) =>
            other.dedupHash === row.dedupHash ||
            (row.externalId !== null &&
              other.source === row.source &&
              other.externalId === row.externalId),
        );
        if (!known) rows.push({ ...row, id: `offre-${String(rows.length + 1)}` });
      }
      return Promise.resolve({ count: rows.length - before });
    },
    findUniqueOrThrow: ({ where }: { where: { dedupHash: string } }) =>
      Promise.resolve(rows.find((row) => row.dedupHash === where.dedupHash)),
  };
  return { jobOffer } as unknown as PrismaService;
}

const offer = offerContentSchema.parse({
  title: 'Dev React',
  company: 'Acme',
  descriptionRaw: 'Une offre',
});

it('écarte une offre déjà vue par identifiant ou par empreinte', async () => {
  const service = new OffersService(fakePrisma());
  expect(await service.storeNew('flux-a', [{ ...offer, externalId: '1' }])).toBe(1);
  // Même identifiant, intitulé corrigé par la source.
  expect(await service.storeNew('flux-a', [{ ...offer, title: 'Dev', externalId: '1' }])).toBe(0);
  // Même offre sur un autre site.
  expect(await service.storeNew('flux-b', [{ ...offer, externalId: '9' }])).toBe(0);
  // L'identifiant n'a de sens que pour sa source.
  expect(await service.storeNew('flux-b', [{ ...offer, title: 'Dev', externalId: '1' }])).toBe(1);
});

it('rend l’offre existante quand un texte est importé deux fois', async () => {
  const service = new OffersService(fakePrisma());
  const first = await service.importText(offer);
  expect(first).toMatchObject({ created: true });
  expect(await service.importText(offer)).toEqual({ ...first, created: false });
});
