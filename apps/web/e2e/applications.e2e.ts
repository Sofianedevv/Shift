import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import {
  applicationViewSchema,
  type CoverLetter,
  type MasterProfile,
  type OfferContent,
} from '@shift/shared';
import { type APIRequestContext, expect, type Locator, type Page, test } from '@playwright/test';
import {
  API,
  BEST,
  capture,
  card,
  detail,
  importOffers,
  modal,
  offers,
  openFeed,
  profile,
  register,
  signIn,
} from './fixtures';

// Un seul test à la fois peut ouvrir le faux modèle à l'adresse que connaît le worker.
test.describe.configure({ mode: 'default' });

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

const reply = (text: string, coverLetter: CoverLetter | null = null) => ({
  resume: {
    summary: [],
    experiences: [{ experienceId: 'exp-1', bullets: [{ text, sourceIds: ['exp-1'] }] }],
    projects: [],
    skillIds: [],
  },
  coverLetter,
});

const HONEST = 'Développement de services TypeScript avec PostgreSQL.';

test('prépare un dossier, refuse une invention, le valide, puis note son envoi', async ({
  page,
  request,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Kafka est dans l'offre, pas dans le profil : l'invention la plus probable (ADR-003).
  const invented = 'Développement de services TypeScript avec Kafka.';
  const model = await fakeModel([reply(invented), reply(HONEST)]);
  try {
    await openFeed(page, request);
    await detail(page).getByRole('button', { name: 'Créer un CV' }).click();
    await detail(page).getByRole('radio', { name: 'Moderne' }).check();
    await capture(page, 'jobs-design');
    await detail(page).getByRole('button', { name: 'Créer ce CV' }).click();
    await expect(page.getByText('Dossier en préparation…')).toBeVisible();
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();

    const validate = page.getByRole('button', { name: 'Valider ce dossier' });
    await expect(validate).toBeVisible({ timeout: 30_000 });
    expect(model.received).toHaveLength(2);
    expect(model.received[1]).toContain(invented);
    await expect(page.getByText(HONEST)).toBeVisible();
    await expect(page.getByText(invented)).toHaveCount(0);
    await page.goto('/jobs?status=TO_PREPARE');
    await expect(detail(page).getByRole('link', { name: 'Relire le dossier' })).toBeVisible();

    // Rien n'entre dans la file sans validation humaine.
    await page.goto('/queue');
    await expect(page.getByRole('heading', { name: 'Aucun dossier à envoyer' })).toBeVisible();
    await page.goto('/');
    await page.getByRole('link', { name: '1 dossier à terminer' }).click();
    await validate.click();
    await page.getByRole('link', { name: 'Voir dans la file d’envoi' }).click();
  } finally {
    model.close();
  }

  const dossier = page.getByRole('article').filter({ hasText: BEST });
  await expect(dossier).toContainText('Nombres et noms vérifiés');
  await expect(dossier.getByRole('link', { name: 'Ouvrir la candidature' })).toHaveAttribute(
    'href',
    'https://exemple.fr/postuler',
  );
  await expect(
    dossier.getByRole('list', { name: 'Envoyer cette candidature' }).getByRole('listitem'),
  ).toContainText([
    /^1.*Télécharger le CV/,
    /^2.*Ouvrir la candidature/,
    /^3.*Marquer comme envoyé/,
  ]);
  const download = page.waitForEvent('download');
  await dossier.getByRole('link', { name: 'Télécharger le CV' }).click();
  const file = await readFile(await (await download).path());
  expect(file.subarray(0, 5).toString()).toBe('%PDF-');

  await dossier.getByRole('button', { name: 'Copier le message' }).click();
  await expect(dossier.getByRole('button', { name: 'Copié' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(BEST);

  await dossier.getByRole('button', { name: 'Marquer comme envoyé' }).click();
  await expect(page.getByRole('heading', { name: 'Aucun dossier à envoyer' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Envoyées' })).toContainText(BEST);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(dossier).toBeVisible();
});

test('relance la même demande après une réponse inutilisable', async ({ page, request }) => {
  await signIn(page, request);
  const ids = await importOffers(request, offers);
  const model = await fakeModel([
    {},
    reply(HONEST, [[{ kind: 'connective', text: 'Madame, Monsieur,' }]]),
  ]);
  try {
    await page.goto(`/jobs/${ids[offers.findIndex(({ title }) => title === BEST)] ?? ''}`);
    await page.getByRole('radio', { name: 'Moderne' }).check();
    await page.getByLabel('Rédiger aussi une lettre').check();
    // Sans CV importé, il n'y en a pas d'« autre » à créer.
    await expect(page.getByRole('heading', { name: 'Créer un CV', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Créer mon CV' }).click();
    await expect(page.getByText('L’IA a rendu une réponse inutilisable.')).toBeVisible({
      timeout: 30_000,
    });
    await capture(page, 'dossier-echec');
    await expect(page.locator('input[type=hidden][name=design]')).toHaveValue('MODERN');
    const dossier = page.url();
    await page.goto('/jobs?status=TO_PREPARE');
    await expect(detail(page).getByRole('link', { name: 'Voir le dossier' })).toBeVisible();
    await expect(detail(page).getByRole('link', { name: 'Relire le dossier' })).toHaveCount(0);
    await page.goto(dossier);
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByRole('button', { name: 'Valider ce dossier' })).toBeVisible({
      timeout: 30_000,
    });
    // Lettre comprise : le modèle reçoit deux fois la même demande.
    expect(model.received).toHaveLength(2);
    expect(model.received[1]).toBe(model.received[0]);
  } finally {
    model.close();
  }
});

test('guide la première connexion : CV lu, critères, puis offres classées', async ({
  page,
  request,
}) => {
  const experience = {
    title: 'Développeuse backend',
    company: 'Acme',
    location: null,
    startDate: '2020',
    endDate: '2024',
    ongoing: false,
    achievements: [],
    stack: ['TypeScript', 'PostgreSQL'],
  };
  const model = await fakeModel([
    {},
    {
      // La seconde n'a pas de date dans le CV : elle est à compléter.
      experiences: [experience, { ...experience, company: 'Globex', startDate: null }],
      projects: [],
      skills: ['Node.js'],
      education: [],
      languages: [],
    },
  ]);
  try {
    await register(request);
    for (const offer of offers) {
      const data = { type: 'text', offer };
      await expect(await request.post(`${API}/jobs/import`, { data })).toBeOK();
    }
    await page.context().addCookies((await request.storageState()).cookies);
    await page.setContent(
      `<p>Développeuse backend, Acme puis Globex, 2020 - 2024. ${'TypeScript, PostgreSQL, Node.js. '.repeat(10)}</p>`,
    );
    const buffer = await page.pdf();
    await page.goto('/');
    await expect(page).toHaveURL('/profile');
    const input = page.getByLabel('CV au format PDF');
    const file = { name: 'cv.pdf', mimeType: 'application/pdf' };
    // Au-delà de ce que Next accepte : refusé avant l'envoi, sinon toute la page est perdue.
    await input.setInputFiles({ ...file, buffer: Buffer.alloc(6 * 1024 * 1024) });
    await expect(page.getByText('Ce fichier dépasse 5 Mo.')).toBeVisible();
    await input.setInputFiles({ ...file, buffer });
    // Choisir le fichier suffit : la lecture commence aussitôt. La première réponse est illisible.
    await expect(page.getByText('L’IA a rendu une réponse inutilisable.')).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByText('Votre CV est lu')).toBeVisible({ timeout: 30_000 });
  } finally {
    model.close();
  }
  await page.getByText('CDI', { exact: true }).click();
  await page.getByLabel('Villes où travailler').fill('Lyon');
  const sheet = page.getByRole('region', { name: 'Aperçu de votre profil' });
  await expect(sheet).toContainText('Acme');
  await expect(sheet).toContainText('Lyon');
  await capture(page, 'premiere-connexion-cv-lu');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await capture(page, 'premiere-connexion-mobile');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture(page, 'premiere-connexion-dark');

  // Rien du CV n'est perdu : l'élément incomplet s'ouvre dans le formulaire, avec les critères.
  await page.getByRole('button', { name: 'Compléter dans le formulaire' }).click();
  const start = page
    .getByRole('textbox', { name: 'Début' })
    .and(page.locator('[aria-invalid=true]'));
  await expect(start).toBeVisible();
  await start.fill('2021');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Profil enregistré')).toBeVisible();
  await expect(page.getByLabel('CDI')).toBeChecked();
  await page.reload();
  await expect(page.getByText('Globex, 2021')).toBeVisible();
  await expect(async () => {
    await page.goto('/jobs');
    await expect(card(page, BEST)).toBeVisible({ timeout: 500 });
  }).toPass();
});

/** Conserve un CV sur le profil. L'API refuse un PDF presque sans texte : elle y voit un scan. */
async function importResume(page: Page, request: APIRequestContext) {
  await page.setContent(`<h1>Camille Martin</h1><p>${`${HONEST} `.repeat(10)}</p>`);
  const kept = await request.put(`${API}/profile/resume?fileName=Camille-Martin.pdf`, {
    data: await page.pdf(),
    headers: { 'content-type': 'application/pdf' },
  });
  await expect(kept).toBeOK();
}

test('propose les trois CV sur l’offre et utilise le CV importé tel quel', async ({
  page,
  request,
}) => {
  await signIn(page, request);
  await importResume(page, request);
  await importOffers(request, offers);
  await page.goto('/jobs', { waitUntil: 'networkidle' });
  await card(page, BEST).click();
  const panel = modal(page);
  await expect(panel.getByRole('button', { name: 'Optimiser mon CV' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Créer un CV' })).toBeVisible();
  await capture(page, 'jobs-detail-desktop');
  await panel.getByRole('button', { name: 'Utiliser mon CV' }).click();
  await expect(page.getByText('Dossier prêt à envoyer')).toBeVisible();
  // L'offre reste ouverte, avec la suite à lui donner.
  await expect(panel.getByRole('heading', { name: BEST })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Voir dans la file d’envoi' })).toBeVisible();
  // L'ancien onglet « Prêtes » mène à la file.
  await page.goto('/jobs?status=READY');
  await expect(page).toHaveURL('/queue');
  await expect(page.getByRole('article').filter({ hasText: BEST })).toBeVisible();
});

// Bordeaux, et jamais en télétravail : ces offres restent hors de celles que comptent les autres tests.
const CITY = 'Bordeaux';
const candidate: MasterProfile = {
  ...profile,
  contact: {
    fullName: 'Camille Martin',
    email: 'camille@exemple.fr',
    phone: '06 12 34 56 78',
    location: CITY,
    links: ['https://camille.exemple.fr'],
  },
  skills: ['React', 'Docker', 'Redis', 'GraphQL'].map((name, index) => ({
    id: `skill-${String(index + 1)}`,
    name,
  })),
  education: [
    {
      id: 'edu-1',
      school: 'Université de Bordeaux',
      degree: 'Master informatique',
      startDate: '2017',
      endDate: '2019',
    },
  ],
  languages: [{ id: 'lang-1', name: 'Anglais', level: 'C1' }],
  searchCriteria: {
    ...profile.searchCriteria,
    locations: [CITY],
    targetTitles: ['Développeur backend', 'Ingénieur logiciel'],
  },
};

function offer(
  title: string,
  company: string,
  mission: string,
  asked: string,
  more: Partial<OfferContent> = {},
): OfferContent {
  return {
    title,
    company,
    location: CITY,
    remoteMode: 'HYBRID',
    contractType: 'CDI',
    applyUrl: 'https://exemple.fr/postuler',
    applyEmail: null,
    stackTags: [],
    descriptionRaw: `${company} ${mission}\n\nVos missions\n- Concevoir les nouvelles fonctions avec les utilisateurs\n- Suivre la mise en production\n\nVotre profil\n- ${asked}`,
    ...more,
  };
}

const LETTER = 'Merci de joindre une lettre de motivation.';
const gallery = [
  offer(
    'Développeur backend Node.js',
    'Bastion',
    `édite un logiciel de gestion des accès. ${LETTER}`,
    '4 ans d’expérience\n- TypeScript, Node.js, PostgreSQL, Docker et Redis',
  ),
  offer(
    'Ingénieur logiciel',
    'Quai Nord',
    'planifie les tournées de transporteurs régionaux.',
    '3 ans d’expérience\n- TypeScript, GraphQL, PostgreSQL',
  ),
  offer(
    'Lead développeur backend',
    'Kestrel Paiements',
    'encaisse les règlements de marchés de plein air.',
    '5 ans d’expérience\n- TypeScript, Node.js, PostgreSQL, Redis et Kafka',
  ),
  offer(
    'Développeur full stack React',
    'Atelier Corvus',
    'fabrique des outils de suivi pour les menuiseries.',
    '2 ans d’expérience\n- React, TypeScript, Next.js',
    { remoteMode: 'ONSITE' },
  ),
  offer(
    'Développeur backend Python',
    'Lumen Archives',
    'numérise des fonds photographiques.',
    '3 ans d’expérience\n- Python, Django, PostgreSQL, Docker',
    { remoteMode: 'ONSITE' },
  ),
  offer(
    'Ingénieur logiciel, plateforme de données',
    'Sillage',
    'mesure la consommation d’eau de bâtiments publics.',
    'Python, Kafka, PostgreSQL et Terraform',
    { contractType: 'UNKNOWN' },
  ),
  offer(
    'Chef(fe) d’équipe support applicatif de niveau 2, avec astreintes et déplacements ponctuels en région',
    'Groupe Vantadour Services Financiers',
    'assiste les agences bancaires de sept régions.',
    'Linux, SQL et Jira',
    { location: 'Bordeaux, France; Toulouse, France; Bayonne, France; Pau, France' },
  ),
  offer(
    'Ingénieur DevOps',
    'Nuage Clair',
    'héberge des applications associatives.',
    '4 ans d’expérience\n- Kubernetes, Terraform, Docker, Prometheus',
  ),
  offer(
    'Développeur mobile',
    'Petit Large',
    'réserve des sorties en mer.',
    '3 ans d’expérience\n- Swift, Kotlin, GraphQL',
  ),
  offer(
    'Data engineer',
    'Observatoire du Fret',
    'publie des statistiques de transport.',
    '3 ans d’expérience\n- Python, Spark, Airflow',
  ),
];

/** Prépare un dossier par l'API et le valide une fois son PDF prêt. */
async function readyApplication(
  request: APIRequestContext,
  data: { jobOfferId: string | undefined; resume: 'TAILORED' | 'IMPORTED' },
): Promise<void> {
  const created = await request.post(`${API}/applications`, { data });
  await expect(created).toBeOK();
  const url = `${API}/applications/${applicationViewSchema.parse(await created.json()).id}`;
  const read = async () => applicationViewSchema.parse(await (await request.get(url)).json());
  await expect
    .poll(async () => (await read()).revision.pdf?.status, { timeout: 30_000 })
    .toBe('SUCCEEDED');
  const { status, revision } = await read();
  if (status === 'READY_TO_SEND') return;
  const validated = await request.patch(url, {
    data: { status: 'READY_TO_SEND', revisionId: revision.id },
  });
  await expect(validated).toBeOK();
}

test('affiche chaque page sans débordement ni erreur, en grand et en petit', async ({
  page,
  request,
}) => {
  test.slow();
  await signIn(page, request, candidate);
  await importResume(page, request);
  const [withLetter, imported, ...others] = await importOffers(request, gallery);
  for (const id of others.slice(-2)) {
    const data = { decision: 'APPLIED' };
    await expect(await request.put(`${API}/jobs/${id}/triage`, { data })).toBeOK();
  }
  const letter: CoverLetter = [
    [{ kind: 'connective', text: 'Madame, Monsieur,' }],
    [
      { kind: 'connective', text: 'Je vous adresse ma candidature pour ce poste.' },
      { kind: 'claim', text: HONEST, sourceIds: ['exp-1'] },
    ],
    [{ kind: 'connective', text: 'Je me tiens à votre disposition pour un entretien.' }],
  ];
  const model = await fakeModel([reply(HONEST, letter)]);
  try {
    await readyApplication(request, { jobOfferId: withLetter, resume: 'TAILORED' });
    await readyApplication(request, { jobOfferId: imported, resume: 'IMPORTED' });
  } finally {
    model.close();
  }

  await page.goto('/queue');
  const letterDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Télécharger la lettre' }).click();
  const letterFile = await letterDownload;
  expect(letterFile.suggestedFilename()).toBe('Lettre_Bastion_Developpeur-backend-Node-js.pdf');
  expect((await readFile(await letterFile.path())).subarray(0, 5).toString()).toBe('%PDF-');
  await page.goto(`/jobs/${withLetter ?? ''}?document=letter`);
  await expect(page.getByRole('link', { name: 'Télécharger la lettre' })).toBeVisible();
  // Le trait suit l'onglet ouvert.
  const documents = page.getByRole('navigation', { name: 'Documents' });
  const left = async (locator: Locator) => Math.round((await locator.boundingBox())?.x ?? NaN);
  for (const name of ['CV', 'Lettre']) {
    const tab = documents.getByRole('link', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => left(documents.locator('.tab-mark'))).toBe(await left(tab));
  }
  await capture(page, 'dossier-lettre');

  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  for (const [size, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    // La liste et le détail se côtoient dès 1024 px : la largeur où ils ont le moins de place.
    ['tablet', { width: 1024, height: 768 }],
    ['mobile', { width: 390, height: 844 }],
  ] as const) {
    await page.setViewportSize(viewport);
    for (const [name, path] of [
      ['accueil', '/'],
      ['jobs', '/jobs'],
      ['jobs-liste', '/jobs?status=DISCARDED'],
      ['queue', '/queue'],
      ['profile', '/profile'],
    ] as const) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await capture(page, `${name}-${size}`);
      await page.emulateMedia({ colorScheme: 'dark' });
      await capture(page, `${name}-${size}-dark`);
      await page.emulateMedia({ colorScheme: 'light' });
    }
  }
  await page.goto('/jobs', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Voir le détail' }).click();
  await expect(page.getByRole('dialog').getByText('Votre profil')).toBeVisible();
  await capture(page, 'jobs-detail-mobile');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer un CV' }).click();
  await expect(page.getByRole('radio', { name: 'Classique' })).toBeChecked();
  await capture(page, 'jobs-design-mobile');
  // Le plus petit téléphone : les trois designs passent à la ligne.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/jobs/${others[0] ?? ''}`, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: 'Éditorial' }).scrollIntoViewIfNeeded();
  await capture(page, 'dossier-design-320');
  expect(errors).toEqual([]);
});
