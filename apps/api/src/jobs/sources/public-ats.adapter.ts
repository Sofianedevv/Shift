import { z } from 'zod';
import type { FieldPaths } from '../../config/job-sources.js';
import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import { decodeEntities, mapOffer, mapOffers, parseJson, valueAt } from './offer-mapping.js';
import { fetchPublicText } from './public-fetch.js';

/** `slug` est l'identifiant de l'entreprise dans l'adresse de son tableau d'offres. */
export const atsSourcesSchema = z.array(
  z.strictObject({
    provider: z.enum(['greenhouse', 'lever', 'ashby']),
    slug: z.string().regex(/^[\w.-]{1,60}$/),
    company: z.string().min(1).max(300),
  }),
);

export type AtsSource = z.infer<typeof atsSourcesSchema>[number];

type Provider = {
  url: (slug: string) => string;
  /** Absent quand la réponse est directement un tableau. */
  itemsPath?: string;
  fields: Omit<FieldPaths, 'company' | 'descriptionRaw'>;
  description: (item: unknown) => unknown;
};

const PROVIDERS: Record<AtsSource['provider'], Provider> = {
  greenhouse: {
    url: (slug) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
    itemsPath: 'jobs',
    fields: {
      externalId: 'id',
      title: 'title',
      location: 'location.name',
      // Greenhouse n'a pas de champ dédié : le télétravail figure dans le lieu.
      remoteMode: 'location.name',
      applyUrl: 'absolute_url',
    },
    // Greenhouse échappe tout son HTML.
    description: (item) => {
      const content = valueAt(item, 'content');
      return typeof content === 'string' ? decodeEntities(content) : content;
    },
  },
  lever: {
    url: (slug) => `https://api.lever.co/v0/postings/${slug}?mode=json`,
    fields: {
      externalId: 'id',
      title: 'text',
      location: 'categories.location',
      remoteMode: 'workplaceType',
      contractType: 'categories.commitment',
      applyUrl: 'hostedUrl',
    },
    // Les compétences demandées sont dans `lists`, à part de la description.
    description: (item) =>
      [
        valueAt(item, 'description'),
        ...[valueAt(item, 'lists') ?? []]
          .flat()
          .flatMap((list) => [valueAt(list, 'text'), valueAt(list, 'content')]),
        valueAt(item, 'additional'),
      ]
        .filter((part) => typeof part === 'string')
        .join('\n'),
  },
  ashby: {
    url: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
    itemsPath: 'jobs',
    fields: {
      externalId: 'id',
      title: 'title',
      location: 'location',
      remoteMode: 'workplaceType',
      contractType: 'employmentType',
      applyUrl: 'jobUrl',
    },
    description: (item) => valueAt(item, 'descriptionHtml'),
  },
};

export function atsSourceName({ provider, slug }: AtsSource): string {
  return `${provider}-${slug}`;
}

/** Offres qu'une entreprise publie sur Greenhouse, Lever ou Ashby. */
export class PublicAtsAdapter implements JobSourceAdapter {
  constructor(
    private readonly source: AtsSource,
    private readonly fetchText = fetchPublicText,
  ) {}

  async fetchOffers(): Promise<FetchedOffers> {
    const { slug, company, provider } = this.source;
    const { url, itemsPath, fields, description } = PROVIDERS[provider];
    const name = atsSourceName(this.source);
    const document = parseJson(await this.fetchText(url(slug)), name);
    const items = itemsPath === undefined ? document : valueAt(document, itemsPath);
    if (!Array.isArray(items)) throw new IngestionError(`Liste d'offres introuvable dans ${name}.`);
    return mapOffers(name, items, (item) =>
      mapOffer(
        { ...Object(item), company, fullDescription: description(item) },
        { ...fields, company: 'company', descriptionRaw: 'fullDescription' },
      ),
    );
  }
}
