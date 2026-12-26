import { describe, expect, it } from 'vitest';
import { jobSourcesSchema } from '../../config/job-sources.js';
import { FeedAdapter } from './feed.adapter.js';
import { JobPostingPageAdapter } from './job-posting-page.adapter.js';
import { contractOf, parseContractType, parseRemoteMode } from './offer-mapping.js';

function feed(config: object, body: string): FeedAdapter {
  const [source] = jobSourcesSchema.parse([{ name: 'test', url: 'https://exemple.fr', ...config }]);
  if (!source) throw new Error('source absente');
  return new FeedAdapter(source, () => Promise.resolve(body));
}

const rssItem = `<item><title>Dev &amp; Ops</title><link>https://exemple.fr/1</link>
  <guid isPermaLink="false">a1</guid><description><![CDATA[<p>Poste</p>]]></description>
  <category>React</category><category>Node.js</category></item>`;
const rss = (items: string) => `<rss><channel><title>Flux</title>${items}</channel></rss>`;

describe('FeedAdapter', () => {
  it('lit un flux RSS et compte les éléments illisibles', async () => {
    const result = await feed(
      { format: 'xml' },
      rss(`${rssItem}<item><title>Vide</title></item>`),
    ).fetchOffers();
    expect(result.rejectedCount).toBe(1);
    expect(result.offers).toEqual([
      expect.objectContaining({
        externalId: 'a1',
        title: 'Dev & Ops',
        company: null,
        applyUrl: 'https://exemple.fr/1',
        descriptionRaw: '<p>Poste</p>',
        stackTags: ['React', 'Node.js'],
      }),
    ]);
  });

  it('distingue un flux vide d’un document qui n’est pas un flux', async () => {
    await expect(feed({ format: 'xml' }, rss('')).fetchOffers()).resolves.toMatchObject({
      offers: [],
    });
    await expect(feed({ format: 'xml' }, '<html/>').fetchOffers()).rejects.toThrow('introuvable');
  });

  it('lit une API JSON selon ses chemins', async () => {
    const config = {
      format: 'json',
      itemsPath: 'data.jobs',
      fields: { title: 'name', company: 'org.name', descriptionRaw: 'body', externalId: 'id' },
    };
    const body = { data: { jobs: [{ id: 7, name: 'Dev', org: { name: 'Acme' }, body: 'x' }] } };
    const { offers } = await feed(config, JSON.stringify(body)).fetchOffers();
    expect(offers).toEqual([
      expect.objectContaining({ externalId: '7', title: 'Dev', company: 'Acme' }),
    ]);
  });

  it('signale une configuration qui ne lit aucune offre', async () => {
    const config = { format: 'json', fields: { title: 'absent', descriptionRaw: 'body' } };
    await expect(feed(config, '[{"body":"x"}]').fetchOffers()).rejects.toThrow('chemins');
  });
});

describe('JobPostingPageAdapter', () => {
  const read = (html: string) =>
    new JobPostingPageAdapter('https://exemple.fr/offre', () => Promise.resolve(html));
  const page = (...postings: object[]) =>
    read(
      `<script>var a = 1 > 0;</script>
       <script type="application/ld+json">{cassé</script>
       <SCRIPT id="offre" type='application/ld+json'>${JSON.stringify({ '@graph': postings })}</SCRIPT>`,
    );
  const posting = {
    '@type': 'JobPosting',
    title: 'Dev',
    description: 'Poste',
    hiringOrganization: { name: 'Acme' },
    jobLocation: [{ address: { addressLocality: 'Lyon' } }],
    jobLocationType: 'TELECOMMUTE',
    employmentType: ['INTERN'],
  };

  it('lit l’offre décrite par la page', async () => {
    const { offers } = await page({ '@type': 'WebPage' }, posting).fetchOffers();
    expect(offers).toEqual([
      expect.objectContaining({
        company: 'Acme',
        location: 'Lyon',
        remoteMode: 'REMOTE',
        contractType: 'INTERNSHIP',
        applyUrl: 'https://exemple.fr/offre',
      }),
    ]);
  });

  it('refuse une page sans offre ou avec plusieurs offres', async () => {
    await expect(page().fetchOffers()).rejects.toThrow('importer l');
    await expect(page(posting, posting).fetchOffers()).rejects.toThrow('importer l');
  });

  it.each(['<script ', '<script type="application/ld+json">', '<script type=application/ld+json '])(
    'ne bloque pas le worker sur une page piégée : « %s »',
    async (tag) => {
      const trap = tag.repeat(60_000);
      await expect(read(trap).fetchOffers()).rejects.toThrow('importer l');
      await expect(read(`${trap}</script>`).fetchOffers()).rejects.toThrow('importer l');
    },
  );
});

it.each([
  ['Télétravail partiel', 'HYBRID'],
  ['Pas de télétravail', 'ONSITE'],
  ['100% remote', 'REMOTE'],
  ['true', 'REMOTE'],
  ['Paris', 'UNKNOWN'],
])('lit le mode de travail « %s »', (text, expected) => {
  expect(parseRemoteMode(text)).toBe(expected);
});

it.each([
  ['CDI', 'CDI'],
  ['Contrat en alternance (CDD)', 'APPRENTICESHIP'],
  ['Unbefristeter Arbeitsvertrag', 'CDI'],
  ['Befristeter Arbeitsvertrag', 'CDD'],
  ['International', 'UNKNOWN'],
  ['FULL_TIME', 'UNKNOWN'],
])('lit le contrat « %s »', (text, expected) => {
  expect(parseContractType(text)).toBe(expected);
});

it.each([
  ['Offre de stage : data', '', 'INTERNSHIP'],
  ['Praktikant Consulting (m/w/d)', '', 'INTERNSHIP'],
  ['Développeur web en alternance', '', 'APPRENTICESHIP'],
  ['Marketing Manager (befristet auf 8 Monate)', '', 'CDD'],
  ['Senior Accountant, International', '', 'UNKNOWN'],
  ['Account Executive, Early-Stage Startups', '', 'UNKNOWN'],
  ['Développeur', '<p>Permanent position (CDI) based in Paris</p>', 'CDI'],
  ['Développeur', 'CDI ou CDD selon profil', 'UNKNOWN'],
])('déduit le contrat de « %s » et « %s » → %s', (title, descriptionRaw, expected) => {
  expect(contractOf({ contractType: 'UNKNOWN', title, descriptionRaw })).toBe(expected);
  expect(contractOf({ contractType: 'FREELANCE', title, descriptionRaw })).toBe('FREELANCE');
});
