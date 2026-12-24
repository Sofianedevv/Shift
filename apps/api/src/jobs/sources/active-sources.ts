import type { Env } from '../../config/env.js';
import atsSources from '../config/ats-sources.json' with { type: 'json' };
import { AdzunaAdapter } from './adzuna.adapter.js';
import { ArbeitnowAdapter } from './arbeitnow.adapter.js';
import { FeedAdapter } from './feed.adapter.js';
import { FranceTravailAdapter } from './france-travail.adapter.js';
import type { JobSourceAdapter } from './job-source-adapter.js';
import { atsSourceName, atsSourcesSchema, PublicAtsAdapter } from './public-ats.adapter.js';

/** Sources utilisables avec cette configuration ; `warn` reçoit le motif de chaque source inactive. */
export function activeSources(
  env: Env,
  warn: (message: string) => void,
): Map<string, JobSourceAdapter> {
  const sources = new Map<string, JobSourceAdapter>();
  const keywords = env.JOB_SEARCH_KEYWORDS;

  const { FRANCE_TRAVAIL_CLIENT_ID: clientId, FRANCE_TRAVAIL_CLIENT_SECRET: clientSecret } = env;
  if (clientId && clientSecret) {
    sources.set('france-travail', new FranceTravailAdapter({ clientId, clientSecret, keywords }));
  } else {
    warn(
      'Source france-travail inactive : renseigner FRANCE_TRAVAIL_CLIENT_ID et FRANCE_TRAVAIL_CLIENT_SECRET.',
    );
  }

  const { ADZUNA_APP_ID: appId, ADZUNA_APP_KEY: appKey, ADZUNA_COUNTRY: country } = env;
  if (appId && appKey) {
    sources.set('adzuna', new AdzunaAdapter({ appId, appKey, country, keywords }));
  } else {
    warn('Source adzuna inactive : renseigner ADZUNA_APP_ID et ADZUNA_APP_KEY.');
  }

  if (env.ARBEITNOW_ENABLED) sources.set('arbeitnow', new ArbeitnowAdapter());
  for (const source of atsSourcesSchema.parse(atsSources)) {
    sources.set(atsSourceName(source), new PublicAtsAdapter(source));
  }
  for (const source of env.JOB_SOURCES) sources.set(source.name, new FeedAdapter(source));
  return sources;
}
