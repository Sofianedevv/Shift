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
  applyUrl: 'https://exemple.fr/postuler',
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
  await expect(card(page)).toHaveText(BEST);
}

const titles = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('heading');
/** Titre de la carte du dessus : les suivantes, et celles qui partent, sont inertes. */
const card = (page: Page) => page.locator('article:not([inert])').getByRole('heading');
const row = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title });

test('classe par score, filtre et ouvre le détail des critères', async ({ page, request }) => {
  await openFeed(page, request);
  await page.goto('/jobs/list');
  await expect(titles(page)).toHaveText([BEST, MIDDLE, LOWEST]);

  const best = row(page, BEST);
  await expect(best).toContainText('Excellente');
  await expect(best.getByText('Compétences', { exact: true })).toBeHidden();
  await best.getByText('Détail du score').click();
  await expect(page).toHaveURL('/jobs/list');
  await expect(best.getByText('3 sur 4 dans votre CV')).toBeVisible();
  await expect(best.getByText('41 / 55')).toBeVisible();
  await expect(best.getByText('3 ans attendus, 5 ans dans le profil')).toBeVisible();
  await expect(best.getByText('Contrat recherché')).toBeVisible();

  const vague = row(page, LOWEST);
  await vague.getByText('Détail du score').click();
  // Ni le niveau ni le contrat ne sont dans l'offre.
  await expect(vague.getByText('Non noté')).toHaveCount(2);
  await expect(vague.getByText('Contrat non précisé, à vérifier')).toBeVisible();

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
  await page.goto('/jobs/list');

  const keep = row(page, BEST).getByRole('button', { name: 'Garder' });
  await keep.click();
  await expect(keep).toHaveAttribute('aria-pressed', 'true');
  await row(page, LOWEST).getByRole('button', { name: 'Passer' }).click();
  await expect(titles(page)).toHaveText([BEST, MIDDLE]);

  await page.goto('/jobs/list?status=KEPT');
  await expect(titles(page)).toHaveText([BEST]);
  await page.goto('/jobs/list?status=NEW');
  await expect(titles(page)).toHaveText([MIDDLE]);
  await page.goto('/jobs/list?status=PASSED');
  await expect(titles(page)).toHaveText([LOWEST]);
  await row(page, LOWEST).getByRole('button', { name: 'Passer' }).click();
  await expect(titles(page)).toHaveCount(0);

  await page.goto('/jobs/list');
  await expect(titles(page)).toHaveText([BEST, MIDDLE, LOWEST]);
  await row(page, BEST).getByRole('link', { name: 'Préparer' }).click();
  await expect(page).toHaveURL(/#application$/);
  await expect(page.getByRole('heading', { name: 'Votre dossier' })).toBeInViewport();
});

async function dragCard(page: Page, distance: number): Promise<void> {
  const box = await card(page).boundingBox();
  if (!box) throw new Error('Carte introuvable.');
  const [x, y] = [box.x + 20, box.y + 10];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + distance, y, { steps: 8 });
  await page.mouse.up();
}

test('trie la pile au geste, au bouton et au clavier', async ({ page, request }) => {
  await openFeed(page, request);

  // Un geste trop court ne trie rien et n'ouvre pas l'offre.
  await dragCard(page, 40);
  await expect(card(page)).toHaveText(BEST);
  await expect(page).toHaveURL('/jobs');

  await dragCard(page, 200);
  await expect(card(page)).toHaveText(MIDDLE);
  await expect(page.getByRole('status')).toContainText('Match, offre gardée');
  await page.getByRole('button', { name: 'Passer' }).click();
  await expect(card(page)).toHaveText(LOWEST);
  await page.getByRole('button', { name: 'Annuler le dernier choix' }).click();
  await expect(card(page)).toHaveText(MIDDLE);
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toHaveText(LOWEST);
  await page.getByRole('button', { name: 'Garder' }).click();
  await expect(page.getByRole('heading', { name: 'Plus d’offre à trier' })).toBeVisible();

  await page.getByRole('link', { name: 'À postuler' }).click();
  await expect(titles(page)).toHaveText([BEST, LOWEST]);
});

test('ouvre l’offre au clic, puis revient à une pile à jour', async ({ page, request }) => {
  await openFeed(page, request);
  await page.getByRole('button', { name: 'Garder' }).click();
  await card(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(MIDDLE);
  await expect(page.getByRole('link', { name: 'Postuler', exact: true })).toHaveAttribute(
    'href',
    'https://exemple.fr/postuler',
  );
  await page.goBack();
  await expect(card(page)).toHaveText(MIDDLE);
});

test('choisit contrats et villes dans le profil, ce qui filtre les offres', async ({
  page,
  request,
}) => {
  await openFeed(page, request);
  await page.getByRole('link', { name: 'Profil' }).click();
  const search = page.getByRole('form', { name: 'Votre recherche' });
  await expect(search.getByLabel('CDI')).toBeChecked();

  await search.getByRole('button', { name: 'Retirer Lyon' }).click();
  await search.getByRole('button', { name: 'Enregistrer ma recherche' }).click();
  await expect(search.getByRole('alert')).toHaveText('Indiquez au moins une ville.');

  await search.getByLabel('Stage').check();
  await search.getByLabel('Alternance').check();
  await search.getByLabel('Villes où travailler').fill('Marseille');
  await search.getByRole('button', { name: 'Enregistrer ma recherche' }).click();
  await expect(search.getByRole('button', { name: 'Enregistrer ma recherche' })).toBeDisabled();
  await page.reload();
  for (const label of ['CDI', 'Stage', 'Alternance']) {
    await expect(search.getByLabel(label)).toBeChecked();
  }
  await expect(search.getByRole('list', { name: 'Villes choisies' })).toContainText('Marseille');

  // Les trois offres sont à Lyon.
  await expect(async () => {
    await page.goto('/jobs/list?status=DISCARDED');
    await expect(titles(page)).toHaveCount(3, { timeout: 500 });
  }).toPass();
});

test('déclare une candidature, puis se ravise', async ({ page, request }) => {
  await openFeed(page, request);
  await page.getByRole('button', { name: 'Garder' }).click();
  await expect(card(page)).toHaveText(MIDDLE);
  await page.goto('/saved');
  const applied = page.getByRole('region', { name: 'Déjà postulé' });
  await row(page, BEST).getByRole('button', { name: 'J’ai postulé' }).click();
  await expect(applied.getByRole('heading', { name: BEST })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aucune offre gardée' })).toBeVisible();

  await row(page, BEST).getByRole('link', { name: BEST }).click();
  const button = page.getByRole('button', { name: 'J’ai postulé' });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await button.click();
  await expect(page.getByRole('button', { name: 'Garder' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('/saved');
  await expect(titles(page)).toHaveText([BEST]);
  await expect(applied).toHaveCount(0);
});
