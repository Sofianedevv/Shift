import { FeedAdapter } from './feed.adapter.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import { mergeOffers } from './offer-mapping.js';
import type { fetchPublicText } from './public-fetch.js';

type AdzunaConfig = { appId: string; appKey: string; country: string; keywords: string[] };

/** Agrégateur multi-sites : `redirect_url` mène à l'annonce d'origine, dont il ne rend qu'un extrait. */
export class AdzunaAdapter implements JobSourceAdapter {
  constructor(
    private readonly config: AdzunaConfig,
    private readonly fetchText?: typeof fetchPublicText,
  ) {}

  async fetchOffers(): Promise<FetchedOffers> {
    const results: FetchedOffers[] = [];
    for (const keyword of this.config.keywords) {
      results.push(await this.search(keyword).fetchOffers());
    }
    return mergeOffers(results);
  }

  private search(keyword: string): FeedAdapter {
    const { appId, appKey, country } = this.config;
    // shortcut: les 50 offres les plus récentes par mot-clé ; paginer si une collecte en laisse passer.
    const query = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      what: keyword,
      results_per_page: '50',
      sort_by: 'date',
    });
    return new FeedAdapter(
      {
        name: 'adzuna',
        format: 'json',
        url: `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${query.toString()}`,
        itemsPath: 'results',
        fields: {
          externalId: 'id',
          title: 'title',
          company: 'company.display_name',
          location: 'location.display_name',
          contractType: 'contract_type',
          applyUrl: 'redirect_url',
          descriptionRaw: 'description',
        },
      },
      this.fetchText,
    );
  }
}
