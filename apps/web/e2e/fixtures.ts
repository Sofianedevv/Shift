import {
  importedOfferSchema,
  jobFeedSchema,
  type MasterProfile,
  masterProfileViewSchema,
  type OfferContent,
} from '@shift/shared';
import { type APIRequestContext, expect, type Page } from '@playwright/test';

export const API = 'http://127.0.0.1:3201';
const WEB = 'http://127.0.0.1:3200';

export const profile: MasterProfile = {
  contact: {
    fullName: 'Camille Test',
    email: 'camille@exemple.fr',
    phone: null,
    location: null,
    links: [],
  },
  experiences: [
    {
      id: 'exp-1',
      company: 'Acme',
      title: 'Développeuse backend',
      location: null,
      startDate: '2020-01',
      endDate: '2024-12',
      achievements: [],
      stack: ['TypeScript', 'Node.js', 'PostgreSQL'],
    },
  ],
  projects: [],
  skills: [],
  education: [],
  languages: [],
  searchCriteria: {
    contractTypes: ['CDI'],
    remoteModes: [],
    locations: ['Lyon'],
    languages: [],
    targetTitles: ['Développeur backend'],
    excludedTitleKeywords: [],
  },
};

const base: Omit<OfferContent, 'title' | 'descriptionRaw'> = {
  company: 'Initech',
  location: 'Lyon',
  remoteMode: 'HYBRID',
  contractType: 'CDI',
  applyUrl: 'https://exemple.fr/postuler',
  applyEmail: null,
  stackTags: [],
};
export const BEST = 'Développeur backend TypeScript';
export const MIDDLE = 'Développeur mobile junior';
export const LOWEST = 'Comptable fournisseurs';
export const offers: OfferContent[] = [
  { ...base, title: LOWEST, contractType: 'UNKNOWN', descriptionRaw: 'Saisie des factures.' },
  { ...base, title: MIDDLE, descriptionRaw: 'Swift, Kotlin, React Native et Rust.' },
  {
    ...base,
    title: BEST,
    descriptionRaw: 'TypeScript, Node.js, PostgreSQL et Kafka. 3 ans d’expérience.',
  },
];

/** Un profil neuf par test, ouvert dans le navigateur. */
export async function signIn(
  page: Page,
  request: APIRequestContext,
  content: MasterProfile = profile,
): Promise<string> {
  const created = await request.post(`${API}/profiles`, {
    data: { email: `e2e-${crypto.randomUUID()}@exemple.fr`, profile: content },
  });
  const { userId } = masterProfileViewSchema.parse(await created.json());
  await page.context().addCookies([{ name: 'shift_user', value: userId, url: WEB }]);
  return userId;
}

/** Importe les offres et attend leur score. Communes à tous les tests, l'API les dédoublonne. */
export async function importOffers(
  request: APIRequestContext,
  userId: string,
  list: OfferContent[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const offer of list) {
    const imported = await request.post(`${API}/jobs/import`, { data: { type: 'text', offer } });
    ids.push(importedOfferSchema.parse(await imported.json()).offerId);
  }
  await expect
    .poll(async () => {
      const feed = await request.get(`${API}/jobs?userId=${userId}`);
      return jobFeedSchema.parse(await feed.json()).total;
    })
    .toBe(list.length);
  return ids;
}

/** Chaque ligne est un lien, qui porte le titre, le score et les faits de l'offre. */
const rows = (page: Page) => page.getByRole('list', { name: 'Offres' }).getByRole('link');
export const row = (page: Page, title: string) => rows(page).filter({ hasText: title });
export const detail = (page: Page) => page.getByRole('region', { name: 'Détail de l’offre' });

/** Ces offres, dans cet ordre, et aucune autre. */
export async function expectOffers(page: Page, ...titles: string[]): Promise<void> {
  await expect(rows(page)).toHaveText(titles.map((title) => new RegExp(title)));
}

export async function openFeed(page: Page, request: APIRequestContext): Promise<void> {
  await importOffers(request, await signIn(page, request), offers);
  await page.goto('/jobs');
  await expectOffers(page, BEST, MIDDLE, LOWEST);
}
