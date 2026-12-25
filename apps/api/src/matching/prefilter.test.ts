import type { MasterProfile } from '@shift/shared';
import { describe, expect, it } from 'vitest';
import { prefilter, type PrefilterOffer } from './prefilter.js';

const noCriteria: MasterProfile['searchCriteria'] = {
  contractTypes: [],
  remoteModes: [],
  locations: [],
  languages: [],
  targetTitles: [],
  excludedTitleKeywords: [],
};

function profile(criteria: Partial<MasterProfile['searchCriteria']> = {}): MasterProfile {
  return {
    contact: { fullName: 'Test', email: 't@exemple.fr', phone: null, location: null, links: [] },
    experiences: [],
    projects: [],
    skills: [],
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
};

describe('prefilter', () => {
  it('accepte tout sans critère', () => {
    expect(prefilter(profile(), offer).passed).toBe(true);
  });

  it.each([
    [{ contractTypes: ['CDD'] }, 'contrat « CDI »'],
    [{ remoteModes: ['REMOTE'] }, 'mode de travail « Sur site »'],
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
    expect(prefilter(profile({ languages: ['fr'] }), english).justification).toContain(
      'rédigée en anglais',
    );
    expect(prefilter(profile({ languages: ['fr', 'en'] }), english).passed).toBe(true);
    // Texte trop court pour trancher.
    expect(prefilter(profile({ languages: ['fr'] }), offer).passed).toBe(true);
  });

  it('garde une offre dont la ville reste incertaine', () => {
    const wanted = profile({ locations: ['Lyon'] });
    expect(prefilter(wanted, { ...offer, location: 'France' }).passed).toBe(true);
    expect(prefilter(wanted, { ...offer, location: 'Berlin' }).passed).toBe(false);
  });

  it('ignore le lieu d’une offre à distance', () => {
    const remote = { ...offer, remoteMode: 'REMOTE' } as const;
    expect(prefilter(profile({ locations: ['Lyon'] }), remote).passed).toBe(true);
  });
});
