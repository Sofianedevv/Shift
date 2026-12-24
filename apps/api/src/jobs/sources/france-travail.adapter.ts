import { z } from 'zod';
import { IngestionError } from './ingestion-error.js';
import type { FetchedOffers, JobSourceAdapter } from './job-source-adapter.js';
import {
  firstHttpUrl,
  mapOffer,
  mapOffers,
  mergeOffers,
  parseJson,
  valueAt,
} from './offer-mapping.js';
import { fetchPublicText } from './public-fetch.js';

const NAME = 'france-travail';
const TOKEN_URL =
  'https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire';
const SEARCH_URL = 'https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search';

const tokenSchema = z.object({ access_token: z.string().min(1) });

const FIELDS = {
  externalId: 'id',
  title: 'intitule',
  company: 'entreprise.nom',
  location: 'lieuTravail.libelle',
  contractType: 'contract',
  applyUrl: 'link',
  descriptionRaw: 'description',
};

type FranceTravailConfig = { clientId: string; clientSecret: string; keywords: string[] };

/** API Offres d'emploi v2. */
export class FranceTravailAdapter implements JobSourceAdapter {
  constructor(
    private readonly config: FranceTravailConfig,
    private readonly fetchText = fetchPublicText,
  ) {}

  async fetchOffers(): Promise<FetchedOffers> {
    // Ce flux OAuth2 ne délivre pas de refresh token : un jeton neuf (25 min) sert à chaque collecte.
    const token = await this.requestToken();
    const results: FetchedOffers[] = [];
    for (const keyword of this.config.keywords) results.push(await this.search(keyword, token));
    return mergeOffers(results);
  }

  private async requestToken(): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      scope: 'api_offresdemploiv2 o2dsoffre',
    });
    const text = await this.fetchText(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const token = tokenSchema.safeParse(parseJson(text, NAME));
    if (!token.success) throw new IngestionError('Jeton France Travail illisible.');
    return token.data.access_token;
  }

  private async search(keyword: string, token: string): Promise<FetchedOffers> {
    // shortcut: les 150 offres les plus récentes par mot-clé ; paginer si une collecte en laisse passer.
    const query = new URLSearchParams({ motsCles: keyword, sort: '1', range: '0-149' });
    const text = await this.fetchText(`${SEARCH_URL}?${query.toString()}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    // Sans résultat, l'API répond 204 et un corps vide.
    if (text === '') return { offers: [], rejectedCount: 0 };
    const items = valueAt(parseJson(text, NAME), 'resultats');
    if (!Array.isArray(items)) throw new IngestionError('Réponse France Travail sans résultats.');
    return mapOffers(NAME, items, (item) =>
      mapOffer({ ...Object(item), contract: contractOf(item), link: linkOf(item) }, FIELDS),
    );
  }
}

function contractOf(item: unknown): unknown {
  if (valueAt(item, 'alternance') === true) return 'alternance';
  const type = valueAt(item, 'typeContrat');
  return type === 'LIB' ? 'freelance' : type;
}

/** De la candidature directe à la fiche France Travail, qui existe toujours. */
function linkOf(item: unknown): string | null {
  return firstHttpUrl(
    valueAt(item, 'contact.urlPostulation'),
    valueAt(item, 'origineOffre.partenaires.url'),
    valueAt(item, 'origineOffre.urlOrigine'),
    `https://candidat.francetravail.fr/offres/recherche/detail/${String(valueAt(item, 'id'))}`,
  );
}
