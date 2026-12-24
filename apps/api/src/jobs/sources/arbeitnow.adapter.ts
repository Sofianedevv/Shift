import { FeedAdapter } from './feed.adapter.js';
import type { fetchPublicText } from './public-fetch.js';

/** API publique sans clé ; sa première page contient les 300 offres les plus récentes. */
export class ArbeitnowAdapter extends FeedAdapter {
  constructor(fetchText?: typeof fetchPublicText) {
    super(
      {
        name: 'arbeitnow',
        format: 'json',
        url: 'https://www.arbeitnow.com/api/job-board-api',
        itemsPath: 'data',
        fields: {
          externalId: 'slug',
          title: 'title',
          company: 'company_name',
          location: 'location',
          remoteMode: 'remote',
          contractType: 'job_types',
          applyUrl: 'url',
          descriptionRaw: 'description',
          stackTags: 'tags',
        },
      },
      fetchText,
    );
  }
}
