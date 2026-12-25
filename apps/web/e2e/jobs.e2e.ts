import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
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

/** Un profil neuf par test, ouvert dans le navigateur. */
async function signIn(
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

/** Les offres, communes à tous les tests, sont dédoublonnées par l'API. */
async function openFeed(page: Page, request: APIRequestContext): Promise<void> {
  const userId = await signIn(page, request);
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
    for (const { title } of offers) {
      await expect(row(page, title)).toBeVisible({ timeout: 500 });
    }
  }).toPass();
});

test('déclare une candidature, puis se ravise', async ({ page, request }) => {
  await openFeed(page, request);
  // La carte part avant la réponse : recharger la page plus tôt couperait l'enregistrement.
  const recorded = page.waitForEvent('requestfinished', (sent) => sent.method() === 'POST');
  await page.getByRole('button', { name: 'Garder' }).click();
  await recorded;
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

test('importe une offre à la main, puis la retrouve notée dans la pile', async ({
  page,
  request,
}) => {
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
    await expect(card(page)).toHaveText(title, { timeout: 500 });
  }).toPass();
  const top = page.locator('article:not([inert])');
  await expect(top).toContainText('100 %');
  await expect(top).toContainText('Excellente');
});

/** Double du fournisseur de modèle : rend ces réponses dans l'ordre, et note ce qu'il a reçu. */
async function fakeModel(replies: unknown[]) {
  const received: string[] = [];
  const server = createServer((request, response) => {
    void (async () => {
      let body = '';
      for await (const chunk of request) body += String(chunk);
      const isGeneration = request.url === '/v1/responses';
      if (isGeneration) received.push(body);
      const reply = isGeneration ? replies[received.length - 1] : undefined;
      response.writeHead(reply === undefined ? 404 : 200, { 'content-type': 'application/json' });
      const text = JSON.stringify(reply);
      const content = [{ type: 'output_text', text, annotations: [] }];
      const output = [{ type: 'message', role: 'assistant', content }];
      response.end(JSON.stringify({ object: 'response', status: 'completed', output }));
    })();
  });
  await new Promise<void>((resolve) => server.listen(3202, '127.0.0.1', resolve));
  return { received, close: () => server.close() };
}

test('prépare un dossier, refuse une invention, puis le valide et le télécharge', async ({
  page,
  request,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const resume = (text: string) => ({
    resume: {
      summary: [],
      experiences: [{ experienceId: 'exp-1', bullets: [{ text, sourceIds: ['exp-1'] }] }],
      projects: [],
      skillIds: [],
    },
    coverLetter: null,
  });
  // Kafka est dans l'offre, pas dans le profil : l'invention la plus probable (ADR-003).
  const invented = 'Développement de services TypeScript avec Kafka.';
  const honest = 'Développement de services TypeScript avec PostgreSQL.';
  const model = await fakeModel([resume(invented), resume(honest)]);
  try {
    await openFeed(page, request);
    await page.goto('/jobs/list');
    await row(page, BEST).getByRole('link', { name: 'Préparer' }).click();
    await page.getByRole('button', { name: 'Créer un nouveau CV' }).click();

    const validate = page.getByRole('button', { name: 'Valider ce dossier' });
    await expect(validate).toBeVisible({ timeout: 30_000 });
    expect(model.received).toHaveLength(2);
    expect(model.received[1]).toContain(invented);
    await expect(page.getByText(honest)).toBeVisible();
    await expect(page.getByText(invented)).toHaveCount(0);

    // Rien n'entre dans la file sans validation humaine.
    await page.goto('/queue');
    await expect(page.getByRole('heading', { name: 'Aucun dossier à envoyer' })).toBeVisible();
    await page.goBack();
    await validate.click();
    await page.getByRole('link', { name: 'Voir dans « Prêt à envoyer »' }).click();
  } finally {
    model.close();
  }

  const dossier = page.getByRole('article').filter({ hasText: BEST });
  const download = page.waitForEvent('download');
  await dossier.getByRole('link', { name: 'Télécharger le CV' }).click();
  const file = await readFile(await (await download).path());
  expect(file.subarray(0, 5).toString()).toBe('%PDF-');

  await dossier.getByRole('button', { name: 'Copier le texte' }).click();
  await expect(dossier.getByRole('button', { name: 'Copié' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(BEST);
});

test('refuse un profil invalide dans le formulaire comme dans l’API', async ({ page, request }) => {
  const userId = await signIn(page, request);
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  const name = page.getByLabel('Nom complet');
  await name.fill('');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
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
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Camille Corrigée')).toBeVisible();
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
