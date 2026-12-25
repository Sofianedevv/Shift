import { masterProfileViewSchema } from '@shift/shared';
import { expect, type Page, test } from '@playwright/test';
import {
  API,
  BEST,
  detail,
  expectOffers,
  LOWEST,
  MIDDLE,
  offers,
  openFeed,
  profile,
  row,
  signIn,
} from './fixtures';

const openStage = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Étapes' }).getByRole('link', { name }).click();

test('classe par score et détaille les critères', async ({ page, request }) => {
  await openFeed(page, request);
  const panel = detail(page);
  await expect(panel.getByRole('heading', { name: BEST })).toBeVisible();
  await expect(panel).toContainText('Excellente correspondance');
  await expect(panel).toContainText('41/55');
  await expect(panel.getByText('3 sur 4 dans votre CV')).toBeVisible();
  await expect(panel.getByText('3 ans attendus, 5 ans dans le profil')).toBeVisible();
  await expect(panel.getByText('Contrat recherché')).toBeVisible();

  await row(page, LOWEST).click();
  await expect(panel.getByRole('heading', { name: LOWEST })).toBeVisible();
  await expect(panel.getByText('Saisie des factures.')).toBeVisible();
  // Ni le niveau ni le contrat ne sont dans l'offre.
  await expect(panel.getByText('Non noté')).toHaveCount(2);
  await expect(panel.getByText('Contrat non précisé, à vérifier')).toBeVisible();
});

test('filtre, cherche et réinitialise', async ({ page, request }) => {
  await openFeed(page, request);
  await page.getByRole('link', { name: 'Score 75 %+' }).click();
  await expectOffers(page, BEST);
  await page.getByRole('link', { name: '1 filtre actif, effacer' }).click();
  await expectOffers(page, BEST, MIDDLE, LOWEST);

  await page.getByRole('button', { name: 'Filtres' }).click();
  const filters = page.getByRole('dialog', { name: 'Filtres' });
  await filters.getByLabel('Technologie').fill('Kafka');
  await filters.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page).toHaveURL('/jobs?stack=Kafka');
  await expectOffers(page, BEST);

  await page.keyboard.press('/');
  await page.keyboard.type('introuvable');
  await expect(
    page.getByRole('heading', { name: 'Aucune offre ne correspond à ces filtres' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Réinitialiser les filtres' }).click();
  await expectOffers(page, BEST, MIDDLE, LOWEST);
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

test('repart du haut de la liste à chaque filtre', async ({ page, request }) => {
  // Assez bas pour que deux offres dépassent déjà.
  await page.setViewportSize({ width: 1280, height: 300 });
  await openFeed(page, request);
  const scrolled = () =>
    page.getByRole('list', { name: 'Offres' }).evaluate((list) => list.parentElement?.scrollTop);
  await row(page, LOWEST).scrollIntoViewIfNeeded();
  expect(await scrolled()).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'CDI', exact: true }).click();
  await expectOffers(page, BEST, MIDDLE);
  expect(await scrolled()).toBe(0);
});

test('change d’étape juste après une sélection, même si la page tarde', async ({
  page,
  request,
}) => {
  await openFeed(page, request);
  await page.route(/_rsc=/, async (route) => {
    await new Promise((done) => setTimeout(done, 1_000));
    await route.continue();
  });
  await row(page, MIDDLE).click();
  await openStage(page, 'Écartées');
  await expect(page).toHaveURL(/status=DISCARDED$/);
});

test('ajoute à la liste, retire et annule sans quitter la liste', async ({ page, request }) => {
  await openFeed(page, request);
  const panel = detail(page);
  await expect(panel.getByRole('button', { name: 'Passer' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Ajouter à ma liste' }).click();
  await expect(page.getByText('Offre ajoutée à votre liste')).toBeVisible();
  await expect(page.getByRole('link', { name: /Offres.*2 à trier/ })).toBeVisible();
  // L'offre reste ouverte, et ne quitte la liste qu'à l'ouverture d'une autre.
  await expect(panel.getByRole('heading', { name: BEST })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Dans ma liste', pressed: true })).toBeVisible();
  await expectOffers(page, BEST, MIDDLE, LOWEST);
  await row(page, MIDDLE).click();
  await expectOffers(page, MIDDLE, LOWEST);

  await page.keyboard.press('s');
  await expect(page.getByRole('link', { name: /Offres.*1 à trier/ })).toBeVisible();
  await row(page, LOWEST).click();
  await expectOffers(page, LOWEST);
  await page.getByRole('button', { name: 'Annuler' }).last().click();
  await expectOffers(page, MIDDLE, LOWEST);

  await openStage(page, 'À préparer');
  await expectOffers(page, BEST);
  // Cliquer sur le choix enfoncé l'annule.
  await panel.getByRole('button', { name: 'Dans ma liste', pressed: true }).click();
  await expect(page.getByText('Offre retirée de votre liste')).toBeVisible();
  await expect(panel.getByRole('heading', { name: BEST })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Aucune offre à préparer' })).toBeVisible();
  await openStage(page, 'Recommandées');
  await expectOffers(page, BEST, MIDDLE, LOWEST);
});

test('parcourt la liste au clavier, lettres comprises ou non', async ({ page, request }) => {
  // Le texte de l'offre se charge côté client : une fois lu, la page écoute le clavier.
  const textLoaded = page.waitForResponse(/\/paragraphs$/);
  await openFeed(page, request);
  await textLoaded;
  const title = detail(page).getByRole('heading', { level: 2 });
  await page.keyboard.press('ArrowDown');
  await expect(title).toHaveText(MIDDLE);
  await page.keyboard.press('j');
  await expect(title).toHaveText(LOWEST);
  await page.keyboard.press('k');
  await expect(title).toHaveText(MIDDLE);
  await page.keyboard.press('Enter');
  await expect(detail(page)).toBeFocused();

  await page.getByRole('button', { name: 'Désactiver les raccourcis' }).click();
  await page.keyboard.press('s');
  await page.keyboard.press('ArrowUp');
  await expect(title).toHaveText(BEST);
  await expectOffers(page, BEST, MIDDLE, LOWEST);
});

test('retrouve l’offre ouverte en revenant de son dossier', async ({ page, request }) => {
  await openFeed(page, request);
  await expect(detail(page).getByRole('link', { name: 'Voir l’offre' })).toHaveAttribute(
    'href',
    'https://exemple.fr/postuler',
  );
  await row(page, MIDDLE).click();
  await detail(page).getByRole('link', { name: 'Plus d’options' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(MIDDLE);
  await page.getByRole('main').getByRole('link', { name: 'Offres' }).click();
  await expect(detail(page).getByRole('heading', { name: MIDDLE })).toBeVisible();
});

test.describe('sur petit écran', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('ouvre l’offre par-dessus la liste, puis la referme', async ({ page, request }) => {
    await openFeed(page, request);
    const sheet = page.getByRole('dialog', { name: 'Détail de l’offre' });
    await row(page, MIDDLE).click();
    await expect(sheet.getByRole('heading', { name: MIDDLE })).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();

    await row(page, MIDDLE).click();
    await sheet.getByRole('button', { name: 'Ajouter à ma liste' }).click();
    await expect(sheet.getByRole('button', { name: 'Dans ma liste' })).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expectOffers(page, BEST, LOWEST);
  });
});

test('déclare une candidature, puis se ravise', async ({ page, request }) => {
  await openFeed(page, request);
  const applied = detail(page).getByRole('button', { name: 'J’ai postulé' });
  await applied.click();
  await expect(page.getByText('Candidature notée comme envoyée')).toBeVisible();
  await page.getByRole('link', { name: 'Accueil' }).click();
  const recent = page.getByRole('list', { name: 'Candidatures récentes' });
  await expect(recent.getByRole('listitem')).toHaveText([new RegExp(BEST)]);
  await expect(page.getByRole('definition')).toHaveText(['1', '1']);
  const best = page.getByRole('list', { name: 'Meilleures offres à trier' });
  await expect(best.getByRole('link')).toHaveText([new RegExp(MIDDLE), new RegExp(LOWEST)]);
  await page.getByRole('link', { name: 'Tout voir' }).click();
  await expectOffers(page, BEST);

  // Une candidature déclarée par erreur revient dans la liste.
  await expect(applied).toHaveAttribute('aria-pressed', 'true');
  await applied.click();
  await expect(page.getByText('Offre ajoutée à votre liste')).toBeVisible();
  await expect(applied).toHaveAttribute('aria-pressed', 'false');
  await openStage(page, 'À préparer');
  await expectOffers(page, BEST);
  await page.goto('/');
  await expect(page.getByText('Aucune candidature envoyée')).toBeVisible();
  await best.getByRole('link', { name: LOWEST }).click();
  await expect(detail(page).getByRole('heading', { name: LOWEST })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: '1 offre de votre liste sans dossier' }).click();
  await expectOffers(page, BEST);
});

test('importe une offre à la main, puis la retrouve notée', async ({ page, request }) => {
  // Nantes : cette offre reste hors des offres de Lyon que comptent les autres tests.
  const title = 'Développeur backend Node.js';
  const searchCriteria = { ...profile.searchCriteria, locations: ['Nantes'] };
  await signIn(page, request, { ...profile, searchCriteria });

  await page.goto('/jobs/import');
  await page.getByRole('button', { name: 'Importer ce texte' }).click();
  await expect(page.getByLabel('Poste')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Poste').fill(title);
  await page.getByLabel('Entreprise').fill('Globex');
  await page.getByLabel('Lieu', { exact: true }).fill('Nantes');
  await page.getByLabel('Contrat').selectOption('CDI');
  await page
    .getByLabel('Texte de l’annonce')
    .fill('TypeScript, Node.js et PostgreSQL. 3 ans d’expérience.');
  await page.getByRole('button', { name: 'Importer ce texte' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

  // Le worker note l'offre après l'import.
  await expect(async () => {
    await page.goto('/jobs');
    await expect(row(page, title)).toContainText('100 %', { timeout: 500 });
  }).toPass();
});

test('choisit contrats et villes dans le profil, ce qui filtre les offres', async ({
  page,
  request,
}) => {
  await openFeed(page, request);
  await page.getByRole('link', { name: 'Mon profil CV' }).click();
  const criteria = page.getByRole('region', { name: 'Contraintes' });
  await expect(criteria.getByLabel('CDI')).toBeChecked();

  await criteria.getByRole('button', { name: 'Retirer Lyon' }).click();
  await expect(criteria.getByText('Indiquez au moins une ville')).toBeVisible();
  await criteria.getByText('Stage').click();
  await criteria.getByText('Alternance').click();
  // Une ville encore dans le champ, sans Entrée, est enregistrée aussi.
  await criteria.getByLabel('Villes où travailler').fill('Marseille');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Profil enregistré')).toBeVisible();
  await expect(page.getByText('Non enregistré')).toHaveCount(0);

  await page.reload();
  for (const label of ['CDI', 'Stage', 'Alternance']) {
    await expect(criteria.getByLabel(label)).toBeChecked();
  }
  await expect(criteria.getByRole('button', { name: 'Retirer Marseille' })).toBeVisible();

  // Les trois offres sont à Lyon.
  await expect(async () => {
    await page.goto('/jobs?status=DISCARDED');
    for (const { title } of offers) {
      await expect(row(page, title)).toBeVisible({ timeout: 500 });
    }
  }).toPass();
});

test('refuse un profil invalide dans le formulaire comme dans l’API', async ({ page, request }) => {
  const userId = await signIn(page, request);
  await page.goto('/profile');
  const save = page.getByRole('button', { name: 'Enregistrer', exact: true });
  await expect(save).toHaveCount(0);
  const name = page.getByLabel('Nom complet');
  await name.fill('');
  await save.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Champ obligatoire');

  const url = `${API}/profiles/${userId}`;
  const refused = await request.put(url, {
    data: { ...profile, contact: { ...profile.contact, fullName: '' } },
  });
  expect(refused.status()).toBe(400);
  const { version } = masterProfileViewSchema.parse(await (await request.get(url)).json());
  expect(version).toBe(1);

  await name.fill('Camille Corrigée');
  await save.click();
  await expect(page.getByText('Profil enregistré')).toBeVisible();
  await expect(save).toHaveCount(0);
  await page.reload();
  await expect(name).toHaveValue('Camille Corrigée');
});

test('suit le thème du système, puis celui choisi', async ({ page, request }) => {
  await signIn(page, request);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [light, dark] = ['rgb(245, 248, 253)', 'rgb(15, 19, 24)'];
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/profile');
  expect(await background()).toBe(dark);
  const theme = page.getByRole('combobox', { name: 'Thème' });
  const name = page.getByLabel('Nom complet');
  await name.fill('Camille Modifiée');
  await theme.selectOption('Clair');
  await expect.poll(background).toBe(light);
  await expect(name).toHaveValue('Camille Modifiée');
  await name.fill('Camille Martin');
  await page.emulateMedia({ colorScheme: 'light' });
  await theme.selectOption('Sombre');
  await expect.poll(background).toBe(dark);
  await page.reload();
  expect(await background()).toBe(dark);
  await expect(theme).toHaveValue('dark');
});

test('ne perd pas une saisie en changeant de page', async ({ page, request }) => {
  await signIn(page, request);
  await page.goto('/profile');
  const name = page.getByLabel('Nom complet');
  await name.fill('Camille Modifiée');
  const queue = page.getByRole('link', { name: 'File d’envoi' });

  page.once('dialog', (dialog) => void dialog.dismiss());
  await queue.click();
  await expect(name).toHaveValue('Camille Modifiée');
  await expect(page).toHaveURL('/profile');

  page.once('dialog', (dialog) => void dialog.accept());
  await queue.click();
  await expect(page).toHaveURL('/queue');
});

test('pose les en-têtes de sécurité et limite les demandes coûteuses', async ({ request }) => {
  const web = await request.get('/profile');
  expect(web.headers()).toMatchObject({
    'content-security-policy': expect.stringContaining("frame-ancestors 'none'"),
    'x-content-type-options': 'nosniff',
  });
  expect(web.headers()['x-powered-by']).toBeUndefined();

  // Un corps vide est refusé sans atteindre le modèle, mais compte dans la limite.
  const demand = () => request.post(`${API}/profiles/resume-imports`);
  for (let count = 0; count < 10; count++) await demand();
  const blocked = await demand();
  expect(blocked.status()).toBe(429);
  expect(blocked.headers()['x-content-type-options']).toBe('nosniff');
  expect(blocked.headers()['retry-after']).toBeDefined();
});
