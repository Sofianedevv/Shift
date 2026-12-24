import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import { mapOffer, valueAt } from './offer-mapping.js';
import { fetchPublicText } from './public-fetch.js';

const JSON_LD =
  /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;

const FIELDS = {
  title: 'title',
  company: 'hiringOrganization.name',
  location: 'jobLocation.address.addressLocality',
  remoteMode: 'jobLocationType',
  contractType: 'employmentType',
  descriptionRaw: 'description',
};

/** Lit l'offre qu'une page décrit au format schema.org `JobPosting`. */
export class JobPostingPageAdapter implements JobSourceAdapter {
  constructor(
    private readonly url: string,
    private readonly fetchText = fetchPublicText,
  ) {}

  async fetchOffers(): Promise<FetchedOffers> {
    const html = await this.fetchText(this.url);
    const postings = [...html.matchAll(JSON_LD)]
      .flatMap(([, json]) => parseNodes(json ?? ''))
      .filter((node) => [valueAt(node, '@type')].flat().includes('JobPosting'));
    // Plusieurs offres : page de résultats, dont aucune n'est « l'offre » demandée.
    const offer = postings.length === 1 ? mapOffer(postings[0], FIELDS) : null;
    if (!offer) {
      throw new IngestionError(
        "Cette page ne décrit pas une offre unique dans un format lisible : importer l'offre par texte.",
      );
    }
    return {
      offers: [{ ...offer, applyUrl: this.url, externalId: this.url }],
      rejectedCount: 0,
    };
  }
}

function parseNodes(json: string): unknown[] {
  let document: unknown;
  try {
    document = JSON.parse(json);
  } catch {
    // Un autre bloc de la page peut être valide ; sans aucune offre lue, l'appelant échoue.
    return [];
  }
  return [document].flat().flatMap((node) => [node, valueAt(node, '@graph')].flat());
}
