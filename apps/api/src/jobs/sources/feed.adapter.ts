import { XMLParser } from 'fast-xml-parser';
import type { JobSource } from '../../config/job-sources.js';
import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import { mapOffer, valueAt } from './offer-mapping.js';
import { fetchPublicText } from './public-fetch.js';

const xmlParser = new XMLParser({ ignoreAttributes: false, parseTagValue: false });

/** Flux RSS, Atom ou API JSON, décrit par la configuration `JOB_SOURCES`. */
export class FeedAdapter implements JobSourceAdapter {
  constructor(
    private readonly source: JobSource,
    private readonly fetchText = fetchPublicText,
  ) {}

  async fetchOffers(): Promise<FetchedOffers> {
    const items = this.itemsOf(this.parse(await this.fetchText(this.source.url)));
    const offers = items.flatMap((item) => mapOffer(item, this.source.fields) ?? []);
    if (items.length > 0 && offers.length === 0) {
      throw new IngestionError(
        `Aucune offre lisible dans ${this.source.name} : vérifier les chemins de champs.`,
      );
    }
    return { offers, rejectedCount: items.length - offers.length };
  }

  private parse(text: string): unknown {
    try {
      return this.source.format === 'xml' ? xmlParser.parse(text) : JSON.parse(text);
    } catch (cause) {
      throw new IngestionError(`Réponse illisible de ${this.source.name}.`, { cause });
    }
  }

  private itemsOf(document: unknown): unknown[] {
    const { itemsPath, format, name } = this.source;
    const items = itemsPath === undefined ? document : valueAt(document, itemsPath);
    if (Array.isArray(items)) return items;
    if (format === 'xml') {
      // Une balise unique n'est pas lue comme un tableau, et un flux vide n'en contient aucune.
      if (items !== undefined) return [items];
      if (valueAt(document, itemsPath.split('.').slice(0, -1).join('.')) !== undefined) return [];
    }
    throw new IngestionError(`Liste d'offres introuvable dans ${name} : vérifier itemsPath.`);
  }
}
