import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env.js';
import { activeSources } from './active-sources.js';
import { AdzunaAdapter } from './adzuna.adapter.js';
import { ArbeitnowAdapter } from './arbeitnow.adapter.js';
import { FranceTravailAdapter } from './france-travail.adapter.js';
import { type AtsSource, PublicAtsAdapter } from './public-ats.adapter.js';
import type { fetchPublicText } from './public-fetch.js';

/** Rend les corps fournis, dans l'ordre des appels. */
function respond(...bodies: unknown[]) {
  const fetchText = vi.fn<typeof fetchPublicText>();
  for (const body of bodies) {
    fetchText.mockResolvedValueOnce(typeof body === 'string' ? body : JSON.stringify(body));
  }
  return fetchText;
}

describe('FranceTravailAdapter', () => {
  const config = { clientId: 'id', clientSecret: 's&cret', keywords: ['développeur', 'react'] };
  const offer = {
    id: '190ABCD',
    intitule: 'Développeur React',
    description: 'Poste',
    entreprise: { nom: 'Acme' },
    lieuTravail: { libelle: '75 - Paris' },
    typeContrat: 'CDI',
    alternance: false,
    origineOffre: { urlOrigine: 'https://candidat.francetravail.fr/offres/190ABCD' },
  };

  it('demande un jeton, cherche chaque mot-clé et accepte une réponse vide', async () => {
    const fetchText = respond({ access_token: 'jeton' }, { resultats: [offer, { id: 'x' }] }, '');
    const result = await new FranceTravailAdapter(config, fetchText).fetchOffers();

    expect(fetchText.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      body: expect.stringContaining('client_secret=s%26cret') as unknown,
    });
    expect(fetchText.mock.calls[1]?.[0]).toContain('motsCles=d%C3%A9veloppeur');
    expect(fetchText.mock.calls[2]?.[1]?.headers).toMatchObject({ authorization: 'Bearer jeton' });
    expect(result.rejectedCount).toBe(1);
    expect(result.offers).toEqual([
      expect.objectContaining({
        externalId: '190ABCD',
        company: 'Acme',
        location: '75 - Paris',
        contractType: 'CDI',
        applyUrl: 'https://candidat.francetravail.fr/offres/190ABCD',
      }),
    ]);
  });

  it.each([
    [{ contact: { urlPostulation: 'https://acme.fr/postuler' } }, 'https://acme.fr/postuler'],
    [
      {
        contact: { urlPostulation: 'voir le site' },
        origineOffre: { partenaires: [{ url: 'https://partenaire.fr/1' }] },
      },
      'https://partenaire.fr/1',
    ],
    [{ origineOffre: {} }, 'https://candidat.francetravail.fr/offres/recherche/detail/190ABCD'],
  ])('choisit le lien le plus direct de %o', async (links, applyUrl) => {
    const fetchText = respond({ access_token: 'j' }, { resultats: [{ ...offer, ...links }] });
    const adapter = new FranceTravailAdapter({ ...config, keywords: ['dev'] }, fetchText);
    expect((await adapter.fetchOffers()).offers[0]).toMatchObject({ applyUrl });
  });

  it.each([
    [{ alternance: true }, 'APPRENTICESHIP'],
    [{ typeContrat: 'LIB' }, 'FREELANCE'],
    [{ typeContrat: 'MIS' }, 'UNKNOWN'],
  ])('lit le contrat de %o', async (contract, contractType) => {
    const fetchText = respond({ access_token: 'j' }, { resultats: [{ ...offer, ...contract }] });
    const adapter = new FranceTravailAdapter({ ...config, keywords: ['dev'] }, fetchText);
    expect((await adapter.fetchOffers()).offers[0]).toMatchObject({ contractType });
  });

  it('signale un jeton illisible', async () => {
    const adapter = new FranceTravailAdapter(config, respond({ error: 'invalid' }));
    await expect(adapter.fetchOffers()).rejects.toThrow('Jeton');
  });
});

it('AdzunaAdapter réunit les résultats de chaque mot-clé', async () => {
  const offer = (id: string) => ({
    id,
    title: 'Dev',
    description: 'Extrait',
    company: { display_name: 'Acme' },
    location: { display_name: 'Lyon, Rhône' },
    contract_type: 'permanent',
    redirect_url: `https://www.adzuna.fr/land/ad/${id}`,
  });
  const fetchText = respond({ results: [offer('1')] }, { results: [offer('2')] });
  const config = { appId: 'id', appKey: 'clé', country: 'fr', keywords: ['dev', 'c++'] };
  const { offers } = await new AdzunaAdapter(config, fetchText).fetchOffers();

  expect(fetchText.mock.calls[1]?.[0]).toMatch(/\/jobs\/fr\/search\/1\?.*what=c%2B%2B/);
  expect(offers.map(({ externalId }) => externalId)).toEqual(['1', '2']);
  expect(offers[0]).toMatchObject({
    company: 'Acme',
    contractType: 'CDI',
    applyUrl: 'https://www.adzuna.fr/land/ad/1',
  });
});

it('ArbeitnowAdapter lit une offre', async () => {
  const offer = {
    slug: 'dev-berlin-1',
    company_name: 'Acme',
    title: 'Dev',
    description: '<p>R&amp;D</p>',
    remote: true,
    url: 'https://www.arbeitnow.com/jobs/dev-berlin-1',
    tags: ['React'],
    // Le niveau vient souvent avant le contrat.
    job_types: ['Experienced', 'fulltime permanent'],
    location: 'Berlin',
  };
  const { offers } = await new ArbeitnowAdapter(respond({ data: [offer] })).fetchOffers();
  expect(offers).toEqual([
    {
      externalId: 'dev-berlin-1',
      title: 'Dev',
      company: 'Acme',
      location: 'Berlin',
      remoteMode: 'REMOTE',
      contractType: 'CDI',
      applyUrl: 'https://www.arbeitnow.com/jobs/dev-berlin-1',
      applyEmail: null,
      descriptionRaw: '<p>R&D</p>',
      stackTags: ['React'],
    },
  ]);
});

describe('PublicAtsAdapter', () => {
  const read = async (provider: AtsSource['provider'], body: unknown) => {
    const source = { provider, slug: 'acme', company: 'Acme' };
    return (await new PublicAtsAdapter(source, respond(body)).fetchOffers()).offers;
  };

  it('Greenhouse : décode le HTML échappé', async () => {
    const job = {
      id: 7,
      title: 'Dev',
      location: { name: 'Remote - France' },
      absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/7',
      content: '&lt;p&gt;L&amp;#39;équipe R&amp;amp;D&lt;/p&gt;',
    };
    expect(await read('greenhouse', { jobs: [job] })).toEqual([
      expect.objectContaining({
        externalId: '7',
        company: 'Acme',
        remoteMode: 'REMOTE',
        applyUrl: 'https://job-boards.greenhouse.io/acme/jobs/7',
        descriptionRaw: "<p>L'équipe R&D</p>",
      }),
    ]);
  });

  it('Lever : joint les listes de compétences à la description', async () => {
    const posting = {
      id: 'a',
      text: 'Dev',
      categories: { location: 'Paris', commitment: 'Internship' },
      workplaceType: 'hybrid',
      hostedUrl: 'https://jobs.lever.co/acme/a',
      description: '<p>Poste</p>',
      lists: [
        { text: 'Profil', content: '<li>React</li>' },
        { text: 'Plus', content: '<li>Go</li>' },
      ],
    };
    expect(await read('lever', [posting])).toEqual([
      expect.objectContaining({
        location: 'Paris',
        remoteMode: 'HYBRID',
        contractType: 'INTERNSHIP',
        applyUrl: 'https://jobs.lever.co/acme/a',
        descriptionRaw: '<p>Poste</p>\nProfil\n<li>React</li>\nPlus\n<li>Go</li>',
      }),
    ]);
  });

  it('Ashby : lit une offre', async () => {
    const job = {
      id: 'b',
      title: 'Dev',
      location: 'Paris',
      workplaceType: 'OnSite',
      employmentType: 'FullTime',
      jobUrl: 'https://jobs.ashbyhq.com/acme/b',
      descriptionHtml: '<p>Poste</p>',
    };
    expect(await read('ashby', { jobs: [job] })).toEqual([
      expect.objectContaining({
        remoteMode: 'ONSITE',
        contractType: 'UNKNOWN',
        applyUrl: 'https://jobs.ashbyhq.com/acme/b',
      }),
    ]);
  });

  it('distingue un tableau vide d’une réponse inattendue', async () => {
    expect(await read('lever', [])).toEqual([]);
    await expect(read('lever', { ok: false })).rejects.toThrow('introuvable');
    await expect(read('ashby', '<html>')).rejects.toThrow('illisible');
  });
});

describe('activeSources', () => {
  const required = {
    DATABASE_URL: 'postgresql://h/b',
    REDIS_URL: 'redis://h',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('écarte une source sans clé avec un avertissement', () => {
    const warn = vi.fn();
    const names = [...activeSources(parseEnv({ ...required, ADZUNA_APP_ID: 'seul' }), warn).keys()];
    expect(names).toContain('arbeitnow');
    expect(names).not.toContain('adzuna');
    expect(names).not.toContain('france-travail');
    expect(warn.mock.calls.flat()).toEqual([
      expect.stringContaining('FRANCE_TRAVAIL_CLIENT_ID'),
      expect.stringContaining('ADZUNA_APP_KEY'),
    ]);
  });

  it('active les sources dont les clés sont remplies', () => {
    const warn = vi.fn();
    const env = parseEnv({
      ...required,
      FRANCE_TRAVAIL_CLIENT_ID: 'a',
      FRANCE_TRAVAIL_CLIENT_SECRET: 'b',
      ADZUNA_APP_ID: 'c',
      ADZUNA_APP_KEY: 'd',
      ARBEITNOW_ENABLED: 'false',
    });
    const names = [...activeSources(env, warn).keys()];
    expect(names).toEqual(expect.arrayContaining(['france-travail', 'adzuna']));
    expect(names).not.toContain('arbeitnow');
    expect(warn).not.toHaveBeenCalled();
  });
});
