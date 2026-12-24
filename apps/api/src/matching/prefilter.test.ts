import type { MasterProfile } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { prefilter, type PrefilterOffer } from './prefilter.js';

const noCriteria: MasterProfile['searchCriteria'] = {
  contractTypes: [],
  remoteModes: [],
  locations: [],
  languages: [],
  excludedTitleKeywords: [],
};

function profile(
  criteria: Partial<MasterProfile['searchCriteria']> = {},
  skills: string[] = [],
): MasterProfile {
  return {
    contact: { fullName: 'Test', email: 't@exemple.fr', phone: null, location: null, links: [] },
    experiences: [],
    projects: [],
    skills: skills.map((name, index) => ({ id: `skill-${String(index)}`, name })),
    education: [],
    languages: [],
    searchCriteria: { ...noCriteria, ...criteria },
  };
}

const offer: PrefilterOffer = {
  title: 'Développeur React',
  location: 'Paris (75)',
  remoteMode: 'ONSITE',
  contractType: 'CDI',
  descriptionRaw: 'JavaScript et Node.js, C++.',
  stackTags: ['React', 'Kafka'],
};

describe('prefilter', () => {
  it('accepte tout sans critère', () => {
    expect(prefilter(profile(), offer).passed).toBe(true);
  });

  it.each([
    [{ contractTypes: ['CDD'] }, 'contrat CDI'],
    [{ remoteModes: ['REMOTE'] }, 'mode de travail ONSITE'],
    [{ locations: ['Lyon'] }, 'lieu « Paris (75) »'],
    [{ excludedTitleKeywords: ['DEVELOPPEUR'] }, 'intitulé exclu'],
  ] as [Partial<MasterProfile['searchCriteria']>, string][])(
    'écarte selon %o et donne le motif',
    (criteria, reason) => {
      const result = prefilter(profile(criteria), offer);
      expect(result.passed).toBe(false);
      expect(result.justification).toContain(reason);
    },
  );

  it('n’écarte pas une offre dont l’information manque', () => {
    const criteria = profile({
      contractTypes: ['CDD'],
      remoteModes: ['REMOTE'],
      locations: ['Lyon'],
    });
    const vague = {
      ...offer,
      contractType: 'UNKNOWN',
      remoteMode: 'UNKNOWN',
      location: null,
    } as const;
    expect(prefilter(criteria, vague).passed).toBe(true);
  });

  it('écarte une offre écrite dans une langue non retenue', () => {
    const english = {
      ...offer,
      descriptionRaw: 'You will work with the team and own our API. We are looking for you.',
    };
    expect(prefilter(profile({ languages: ['fr'] }), english).justification).toContain('« en »');
    expect(prefilter(profile({ languages: ['fr', 'en'] }), english).passed).toBe(true);
    // Texte trop court pour trancher.
    expect(prefilter(profile({ languages: ['fr'] }), offer).passed).toBe(true);
  });

  it('ignore le lieu d’une offre à distance', () => {
    const remote = { ...offer, remoteMode: 'REMOTE' } as const;
    expect(prefilter(profile({ locations: ['Lyon'] }), remote).passed).toBe(true);
  });

  it('ne cherche que des mots entiers', () => {
    const { justification } = prefilter(
      profile({}, ['Java', 'C', 'C++', 'node.js', 'react']),
      offer,
    );
    expect(justification).toContain('compétences communes : C++, node.js, react.');
  });

  it('liste les technologies de l’offre absentes du profil', () => {
    expect(prefilter(profile({}, ['react']), offer).gaps).toEqual(['Kafka']);
  });
});
