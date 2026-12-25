import {
  importedOfferSchema,
  jobFeedSchema,
  type MasterProfile,
  masterProfileViewSchema,
  type OfferContent,
} from '@shift/shared';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

const API = 'http://127.0.0.1:3201';
const WEB = 'http://127.0.0.1:3200';

const profile: MasterProfile = {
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
  applyUrl: null,
  applyEmail: null,
  stackTags: [],
};
const BEST = 'Développeur backend TypeScript';
const MIDDLE = 'Développeur mobile junior';
const LOWEST = 'Comptable fournisseurs';
const offers: OfferContent[] = [
  { ...base, title: LOWEST, contractType: 'UNKNOWN', descriptionRaw: 'Saisie des factures.' },
  { ...base, title: MIDDLE, descriptionRaw: 'Swift, Kotlin, React Native et Rust.' },
  {
    ...base,
    title: BEST,
    descriptionRaw: 'TypeScript, Node.js, PostgreSQL et Kafka. 3 ans d’expérience.',
  },
];

/** Un profil neuf par test ; les offres, elles, sont dédoublonnées par l'API. */
async function openFeed(page: Page, request: APIRequestContext): Promise<void> {
  const created = await request.post(`${API}/profiles`, {
    data: { email: `e2e-${crypto.randomUUID()}@exemple.fr`, profile },
  });
  const { userId } = masterProfileViewSchema.parse(await created.json());
  for (const offer of offers) {
    const imported = await request.post(`${API}/jobs/import`, { data: { type: 'text', offer } });
    importedOfferSchema.parse(await imported.json());
  }
  await expect
    .poll(async () => {
      const feed = await request.get(`${API}/jobs?userId=${userId}`);
      return jobFeedSchema.parse(await feed.json()).total;
    })
    .toBe(offers.length);
  await page.context().addCookies([{ name: 'shift_user', value: userId, url: WEB }]);
  await page.goto('/jobs');
}

const titles = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('heading');
const row = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title });

test('classe par score, filtre et ouvre le détail des critères', async ({ page, request }) => {
  await openFeed(page, request);
  await expect(titles(page)).toHaveText([BEST, MIDDLE, LOWEST]);

  const best = row(page, BEST);
  await expect(best).toContainText('Excellente');
  await expect(best.getByText('Compétences', { exact: true })).toBeHidden();
  await best.getByText('Détail du score').click();
  await expect(page).toHaveURL('/jobs');
  await expect(best.getByText('3 sur 4 dans votre CV')).toBeVisible();
  await expect(best.getByText('41 / 55')).toBeVisible();
  await expect(best.getByText('3 ans attendus, 5 ans dans le CV maître')).toBeVisible();
  await expect(best.getByText('Contrat recherché')).toBeVisible();

  await page.getByLabel('Score minimum').fill('80');
  await page.getByRole('button', { name: 'Filtrer' }).click();
  await expect(page).toHaveURL(/minScore=80/);
  await expect(titles(page)).toHaveText([BEST]);

  await best.getByRole('link', { name: BEST }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BEST);
  await expect(page.getByRole('region', { name: 'Détail du score' })).toContainText('41 / 55');
});

test('garde, passe, annule et prépare', async ({ page, request }) => {
  await openFeed(page, request);

  const keep = row(page, BEST).getByRole('button', { name: 'Garder' });
  await keep.click();
  await expect(keep).toHaveAttribute('aria-pressed', 'true');
  await row(page, LOWEST).getByRole('button', { name: 'Passer' }).click();
  await expect(titles(page)).toHaveText([BEST, MIDDLE]);

  await page.goto('/jobs?status=KEPT');
  await expect(titles(page)).toHaveText([BEST]);
  await page.goto('/jobs?status=NEW');
  await expect(titles(page)).toHaveText([MIDDLE]);
  await page.goto('/jobs?status=PASSED');
  await expect(titles(page)).toHaveText([LOWEST]);
  await row(page, LOWEST).getByRole('button', { name: 'Passer' }).click();
  await expect(titles(page)).toHaveCount(0);

  await page.goto('/jobs');
  await expect(titles(page)).toHaveText([BEST, MIDDLE, LOWEST]);
  await row(page, BEST).getByRole('link', { name: 'Préparer' }).click();
  await expect(page).toHaveURL(/#application$/);
  await expect(page.getByRole('heading', { name: 'Votre dossier' })).toBeInViewport();
});
