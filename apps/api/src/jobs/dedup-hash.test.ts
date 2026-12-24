import { describe, expect, it } from 'vitest';
import { dedupHash } from './dedup-hash.js';

const offer = {
  title: 'Développeur Full-Stack',
  company: 'Société Générale',
  location: 'Paris',
  contractType: 'CDI',
  descriptionRaw: 'Description du site A',
} as const;

describe('dedupHash', () => {
  it('ignore casse, accents, ponctuation et description', () => {
    expect(
      dedupHash({
        ...offer,
        title: '  DEVELOPPEUR full stack ',
        company: 'Societe-Generale',
        descriptionRaw: 'Description du site B',
      }),
    ).toBe(dedupHash(offer));
  });

  it.each([
    { title: 'Développeur Back-End' },
    { company: 'BNP Paribas' },
    { location: 'Lyon' },
    { contractType: 'APPRENTICESHIP' },
  ] as const)('distingue une offre qui diffère par %o', (difference) => {
    expect(dedupHash({ ...offer, ...difference })).not.toBe(dedupHash(offer));
  });

  it('distingue C, C++ et C#', () => {
    const hashes = ['C', 'C++', 'C#'].map((title) => dedupHash({ ...offer, title }));
    expect(new Set(hashes).size).toBe(3);
  });

  it('ne confond pas deux champs voisins', () => {
    expect(dedupHash({ ...offer, company: 'A B', title: 'C' })).not.toBe(
      dedupHash({ ...offer, company: 'A', title: 'B C' }),
    );
  });

  it('compare aussi la description quand l’entreprise est inconnue', () => {
    const anonymous = { ...offer, company: null };
    expect(dedupHash({ ...anonymous, descriptionRaw: 'Autre poste' })).not.toBe(
      dedupHash(anonymous),
    );
  });
});
