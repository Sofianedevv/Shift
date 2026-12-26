import {
  importedOfferSchema,
  jobFeedSchema,
  type MasterProfile,
  type OfferContent,
} from '@shift/shared';
import { type APIRequestContext, expect, type Page } from '@playwright/test';

export const API = 'http://127.0.0.1:3201';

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

export const PASSWORD = 'orage-violet-42';

/**
 * Un compte neuf par test, connecté dans `request`. Chacun a sa propre adresse IP : la limite de débit
 * des inscriptions compterait sinon tous les tests ensemble.
 */
export async function register(request: APIRequestContext): Promise<string> {
  const email = `e2e-${crypto.randomUUID()}@exemple.fr`;
  const address = Array.from({ length: 3 }, () => Math.floor(Math.random() * 256)).join('.');
  const created = await request.post(`${API}/auth/register`, {
    data: { fullName: 'Camille Test', email, password: PASSWORD },
    headers: { 'x-forwarded-for': `11.${address}` },
  });
  expect(created.status()).toBe(201);
  return email;
}

/** Un compte neuf et son profil, ouverts dans l'API et dans le navigateur. */
export async function signIn(
  page: Page,
  request: APIRequestContext,
  content: MasterProfile = profile,
): Promise<void> {
  await register(request);
  await expect(await request.put(`${API}/profile`, { data: content })).toBeOK();
  await page.context().addCookies((await request.storageState()).cookies);
}

/** Capture la page, qui ne doit pas déborder en largeur. */
export async function capture(page: Page, name: string): Promise<void> {
  await page.screenshot({
    path: `${import.meta.dirname}/../../../artifacts/ui-check/${name}.png`,
    animations: 'disabled',
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow, `débordement horizontal de ${name}`).toBe(0);
}

/** Importe les offres et attend leur score. Communes à tous les tests, l'API les dédoublonne. */
export async function importOffers(
  request: APIRequestContext,
  list: OfferContent[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const offer of list) {
    const imported = await request.post(`${API}/jobs/import`, { data: { type: 'text', offer } });
    ids.push(importedOfferSchema.parse(await imported.json()).offerId);
  }
  await expect
    .poll(async () => {
      const feed = await request.get(`${API}/jobs`);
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

/** Carte du dessus de la pile à trier : la suivante et celle qui sort de l'écran sont inertes. */
export const card = (page: Page, title: string) =>
  page.getByRole('article', { name: title }).and(page.locator(':not([inert])'));
/** Détail ouvert par-dessus la pile, ou par-dessus la liste sur petit écran. */
export const modal = (page: Page) => page.getByRole('dialog', { name: 'Détail de l’offre' });

/** Les trois offres, à trier. */
export async function openDeck(page: Page, request: APIRequestContext): Promise<void> {
  await signIn(page, request);
  await importOffers(request, offers);
  // Le bouton n'agit qu'une fois la page prête : le réseau calme l'annonce.
  await page.goto('/jobs', { waitUntil: 'networkidle' });
  await expect(card(page, BEST)).toBeVisible();
}

/** Les trois offres, déjà en favori : elles s'affichent en liste. */
export async function openFeed(page: Page, request: APIRequestContext): Promise<void> {
  await signIn(page, request);
  for (const id of await importOffers(request, offers)) {
    const data = { decision: 'KEPT' };
    await expect(await request.put(`${API}/jobs/${id}/triage`, { data })).toBeOK();
  }
  await page.goto('/jobs?status=TO_PREPARE');
  await expectOffers(page, BEST, MIDDLE, LOWEST);
}
