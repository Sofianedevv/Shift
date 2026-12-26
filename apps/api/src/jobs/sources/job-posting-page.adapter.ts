import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import { mapOffer, valueAt } from './offer-mapping.js';
import { fetchPublicText } from './public-fetch.js';

const JSON_LD_TYPE = /type\s*=\s*["']?application\/ld\+json/i;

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
    const postings = jsonLdBlocks(html)
      .flatMap(parseNodes)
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

/**
 * Contenu des blocs JSON-LD. La page est découpée avant d'y chercher des balises : une seule expression
 * pour le tout prendrait des minutes sur une page piégée, et bloquerait le worker.
 */
function jsonLdBlocks(html: string): string[] {
  return html
    .split(/<\/script>/i)
    .slice(0, -1)
    .flatMap((part) => {
      const closedTags = part.slice(0, part.lastIndexOf('>') + 1);
      for (const { 0: tag, index } of closedTags.matchAll(/<script[^>]*>/gi)) {
        if (JSON_LD_TYPE.test(tag)) return part.slice(index + tag.length);
      }
      return [];
    });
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
