import { ACCESS_COOKIE, REFRESH_COOKIE } from '@shift/shared';
import { expect, type Page, test } from '@playwright/test';
import {
  API,
  BEST,
  capture,
  card,
  detail,
  importOffers,
  offers,
  PASSWORD,
  profile,
  register,
  row,
  signIn,
} from './fixtures';

const navigation = (page: Page) => page.getByRole('complementary', { name: 'Navigation' });

async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

const sessionOf = async (page: Page) => {
  const cookies = await page.context().cookies();
  return cookies.filter(({ name }) => [ACCESS_COOKIE, REFRESH_COOKIE].includes(name));
};

test('un visiteur lit une offre, s’inscrit pour préparer son CV et la retrouve', async ({
  page,
  request,
}) => {
  await register(request);
  await request.put(`${API}/profile`, { data: profile });
  await importOffers(request, offers);

  // Le navigateur, lui, n'a aucune session. La base contient aussi les offres des autres tests.
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Chercher un emploi ne devrait pas en être un.',
  );
  await expect(navigation(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Importez votre CV', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Voir les offres' }).click();
  await expect(page).toHaveURL('/jobs');
  await expect(navigation(page)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Étapes' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Score/ })).toHaveCount(0);
  await page.getByRole('searchbox').fill(`${BEST} Initech`);
  await expect(page).toHaveURL(/q=/);
  await row(page, BEST).click();
  await expect(detail(page).getByText('PostgreSQL et Kafka')).toBeVisible();
  await expect(detail(page)).not.toContainText('%');
  await capture(page, 'jobs-visiteur-desktop');

  await detail(page).getByRole('button', { name: 'Préparer le CV' }).click();
  // La modale s'ouvre devant l'offre ; la fermer y ramène.
  const dialog = page.getByRole('dialog', { name: 'Connexion' });
  await expect(dialog.getByLabel('Adresse e-mail')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/jobs\?/);
  await expect(detail(page).getByText('PostgreSQL et Kafka')).toBeVisible();
  await detail(page).getByRole('button', { name: 'Préparer le CV' }).click();
  await dialog.getByRole('button', { name: 'S’inscrire' }).click();
  await expect(page.getByLabel('Nom complet')).toBeFocused();
  const submit = page.getByRole('button', { name: 'Créer mon compte' });
  await submit.click();
  await expect(page.getByLabel('Nom complet')).toBeFocused();
  await page.getByLabel('Nom complet').fill('Dominique Test');
  await page.getByLabel('Adresse e-mail').fill(`e2e-${crypto.randomUUID()}@exemple.fr`);
  const password = page.getByLabel('Mot de passe');
  await password.fill('visible');
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('visible');
  await capture(page, 'mot-de-passe-affiche');
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await password.clear();
  await password.fill('court');
  await expect(password).toHaveAccessibleDescription('12 caractères au moins');
  await capture(page, 'register-erreur-desktop');
  await password.fill(PASSWORD);
  await submit.click();

  // Retour à l'offre ; il ne manque plus que le profil.
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BEST);
  await expect(navigation(page).getByText('Dominique Test')).toBeVisible();
  await page.reload();
  await expect(navigation(page).getByText('Dominique Test')).toBeVisible();
  await page.getByRole('link', { name: 'Préparer le CV' }).click();
  await expect(page).toHaveURL('/profile');

  // Sans CV, il reste à dire ce que l'on cherche.
  const steps = page.getByRole('list', { name: 'Étapes' });
  await expect(steps.locator('[aria-current=step]')).toContainText('Importer votre CV');
  await capture(page, 'premiere-connexion-cv');
  await page.getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(steps.locator('[aria-current=step]')).toContainText('Choisir contrat et ville');
  await page.getByText('CDI', { exact: true }).click();
  await page.getByLabel('Villes où travailler').fill('Lyon');
  await capture(page, 'premiere-connexion-criteres');
  await page.getByRole('button', { name: 'Voir mes offres' }).click();
  await expect(page).toHaveURL('/jobs');
  await expect(page.getByRole('navigation', { name: 'Étapes' })).toBeVisible();

  // Le profil existe : on retrouve le formulaire complet.
  await page.goto('/profile');
  await expect(page.getByLabel('Nom complet')).toHaveValue('Dominique Test');
  await expect(page.getByLabel('CDI')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Retirer Lyon' })).toBeVisible();
});

test('un visiteur voit la présentation puis la démo, et peut refuser les animations', async ({
  page,
}) => {
  await page.goto('/');
  // La présentation ouvre la page.
  const film = page.getByLabel(/^Présentation/);
  await expect(film).toBeInViewport({ ratio: 1 });
  await expect(film).toHaveJSProperty('paused', false);
  // La démo, plus bas, attend d'être visible.
  const demo = page.getByLabel(/^Démonstration/);
  await expect(demo).toHaveJSProperty('paused', true);
  await expect(film).toHaveJSProperty('muted', true);
  await film.click();
  await expect(film).toHaveJSProperty('paused', true);
  await film.click();
  await expect(film).toHaveJSProperty('paused', false);
  await page.getByRole('button', { name: 'Activer le son' }).click();
  await expect(film).toHaveJSProperty('muted', false);
  await expect(film).toHaveJSProperty('paused', false);
  await page.getByRole('button', { name: 'Couper le son' }).click();
  await expect(film).toHaveJSProperty('muted', true);

  await demo.scrollIntoViewIfNeeded();
  await expect(demo).toHaveJSProperty('paused', false);
  await expect
    .poll(() => demo.evaluate((video: HTMLVideoElement) => video.currentTime))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Mettre la démo en pause' }).click();
  await expect(demo).toHaveJSProperty('paused', true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Lire la présentation' })).toBeVisible();
  await expect(film).toHaveJSProperty('paused', true);
  await demo.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Lire la démo' })).toBeVisible();
  await expect(demo).toHaveJSProperty('paused', true);
});

test('la présentation se dévoile au défilement, sans rien cacher à qui réduit les animations', async ({
  page,
}) => {
  await page.goto('/');
  // Le texte attend hors de l'écran, puis se place quand sa section arrive.
  const text = page.getByRole('heading', { name: 'Un geste pour trier, un CV prêt à relire' });
  const left = async () => (await text.boundingBox())?.x;
  // À la première image, le défilement ne pilote pas encore l'animation : le texte est à sa place.
  await expect.poll(left).toBeLessThan(0);
  await page.getByLabel(/^Démonstration/).evaluate((demo) => {
    demo.scrollIntoView({ block: 'center' });
  });
  await expect.poll(left).toBeGreaterThan(0);

  const last = page.getByRole('heading', { name: 'Importez votre CV, triez vos premières offres' });
  await expect(last).toHaveCSS('opacity', '0');
  await page.keyboard.press('End');
  await expect(last).toHaveCSS('opacity', '1');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.keyboard.press('Home');
  await expect(last).toHaveCSS('opacity', '1');
});

test('un visiteur arrive en mode jour et peut passer en mode nuit', async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [light, dark] = ['rgb(245, 248, 253)', 'rgb(15, 19, 24)'];
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await background()).toBe(light);
  await page.getByRole('button', { name: 'Mode nuit' }).click();
  await expect.poll(background).toBe(dark);
  await page.reload();
  expect(await background()).toBe(dark);
  await page.getByRole('button', { name: 'Mode jour' }).click();
  await expect.poll(background).toBe(light);
});

test('un visiteur essaie le tri sur des exemples, puis s’inscrit', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const deck = page.getByRole('region', { name: 'Offres à trier' });
  await deck.getByRole('button', { name: 'Voir le détail' }).click();
  await expect(page.getByRole('dialog', { name: 'Offre d’exemple' })).toContainText('44/55');
  await page.keyboard.press('Escape');
  await deck.getByRole('button', { name: 'Favori' }).click();
  await deck.getByRole('button', { name: 'Annuler' }).click();
  await expect(card(page, 'Webdesigner')).toBeVisible();

  await deck.getByRole('button', { name: 'Favori' }).click();
  await deck.getByRole('button', { name: 'Pas intéressé' }).click();
  await deck.getByRole('button', { name: 'Pas intéressé' }).click();
  await expect(deck.getByRole('heading', { name: /^1 favori/ })).toBeVisible();
  await deck.getByRole('button', { name: 'Trier de vraies offres' }).click();
  // La présentation, avec les réponses déjà données, reste derrière.
  const dialog = page.getByRole('dialog', { name: 'Inscription' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL('/');
  await expect(deck.getByRole('heading', { name: /^1 favori/ })).toBeInViewport();

  // Un nouveau venu n'a pas encore d'accès : les appels à l'action mènent aussi à l'inscription.
  const calls = page.getByRole('button', { name: 'Créer mon compte' });
  await expect(calls).toHaveCount(2);
  for (const call of await calls.all()) {
    await call.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    await expect(dialog).toHaveCount(0);
  }
});

test('renvoie d’une page privée vers la connexion, puis y revient', async ({ page, request }) => {
  const email = await register(request);
  for (const path of ['/profile', '/queue']) {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
  }
  // Ouverte directement, la modale se ferme sur l'accueil.
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/queue');
  await logIn(page, email, 'mauvais-mot-de-passe-1');
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'Adresse e-mail ou mot de passe incorrect.',
  );
  await logIn(page, email);
  await expect(page).toHaveURL('/queue');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Aucun dossier à envoyer' })).toBeVisible();
  for (const { httpOnly, sameSite } of await sessionOf(page)) {
    expect({ httpOnly, sameSite }).toEqual({ httpOnly: true, sameSite: 'Lax' });
  }
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Commençons par votre CV' })).toBeVisible();

  await navigation(page).getByRole('button', { name: 'Déconnexion' }).click();
  await expect(navigation(page).getByRole('button', { name: 'Espace candidat' })).toBeVisible();
  expect(await sessionOf(page)).toEqual([]);

  // La modale ouverte depuis une page y laisse, puis ne revient pas à la déconnexion.
  await navigation(page).getByRole('button', { name: 'Espace candidat' }).click();
  await logIn(page, email);
  await expect(navigation(page).getByRole('button', { name: 'Déconnexion' })).toBeVisible();
  await expect(page).toHaveURL('/jobs');
  await navigation(page).getByRole('button', { name: 'Déconnexion' }).click();
  await expect(navigation(page).getByRole('button', { name: 'Espace candidat' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/queue');
  await expect(page).toHaveURL('/login?next=%2Fqueue');
});

test('ne redirige jamais vers un autre site', async ({ page, request }) => {
  const email = await register(request);
  await page.goto('/login?next=%2F%5Cpirate.example');
  await logIn(page, email);
  // Sans profil, l'accueil mène au profil.
  await expect(page).toHaveURL('/profile');
});

test('renouvelle une session expirée sans déconnecter, même en parallèle', async ({
  page,
  request,
}) => {
  await signIn(page, request);
  const before = await sessionOf(page);
  await page.context().clearCookies({ name: ACCESS_COOKIE });
  const pages = await Promise.all([page.context().newPage(), page.context().newPage()]);
  await Promise.all([page, ...pages].map((tab) => tab.goto('/profile')));
  for (const tab of [page, ...pages]) await expect(tab).toHaveURL('/profile');
  const after = await sessionOf(page);
  expect(after).toHaveLength(2);
  expect(after.map(({ value }) => value)).not.toEqual(before.map(({ value }) => value));

  // Une action serveur, page déjà ouverte, renouvelle aussi la session.
  await page.context().clearCookies({ name: ACCESS_COOKIE });
  await page.getByLabel('Nom complet').fill('Camille Renouvelée');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Profil enregistré')).toBeVisible();

  // Sans aucun jeton, elle mène à la connexion.
  await page.context().clearCookies();
  await page.getByLabel('Nom complet').fill('Camille Perdue');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page).toHaveURL('/login?next=%2Fprofile');
});

test('cache le dossier d’un utilisateur aux autres', async ({ page, request, playwright }) => {
  await signIn(page, request);
  const [jobOfferId] = await importOffers(request, offers);
  await page.setContent(`<p>${'Développement de services TypeScript. '.repeat(10)}</p>`);
  const kept = await request.put(`${API}/profile/resume?fileName=cv.pdf`, {
    data: await page.pdf(),
    headers: { 'content-type': 'application/pdf' },
  });
  await expect(kept).toBeOK();
  const created = await request.post(`${API}/applications`, {
    data: { jobOfferId, resume: 'IMPORTED' },
  });
  await expect(created).toBeOK();
  const { id, revision } = (await created.json()) as { id: string; revision: { id: string } };
  const url = `${API}/applications/${id}`;
  await expect(await request.get(`${url}/pdf`)).toBeOK();

  const other = await playwright.request.newContext();
  await register(other);
  for (const path of [url, `${url}/pdf`, `${url}/letter`]) {
    expect((await other.get(path)).status()).toBe(404);
  }
  const data = { status: 'SENT', revisionId: revision.id };
  expect((await other.patch(url, { data })).status()).toBe(409);
  await other.dispose();
});

test('limite les essais sur un compte, quelle que soit l’adresse IP', async ({ request }) => {
  const email = await register(request);
  const attempt = (last: number) =>
    request.post(`${API}/auth/login`, {
      data: { email, password: 'mauvais' },
      headers: { 'x-forwarded-for': `12.0.0.${String(last)}` },
    });
  for (let count = 1; count <= 5; count++) expect((await attempt(count)).status()).toBe(401);
  expect((await attempt(6)).status()).toBe(429);
});

test('affiche les modales de connexion sans débordement', async ({ page }) => {
  for (const [size, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['mobile', { width: 390, height: 844 }],
  ] as const) {
    await page.setViewportSize(viewport);
    for (const [name, path] of [
      ['accueil-visiteur', '/'],
      ['login', '/login'],
      ['register', '/register'],
      ['jobs-visiteur', '/jobs'],
    ] as const) {
      // La vidéo de la présentation charge longtemps : le réseau n'est pas un repère.
      await page.goto(path);
      if (path === '/login' || path === '/register') {
        await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
      }
      await capture(page, `${name}-${size}`);
    }
  }
});
