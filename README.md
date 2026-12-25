# Shift

[![CI](https://github.com/Sofianedevv/Shift/actions/workflows/ci.yml/badge.svg)](https://github.com/Sofianedevv/Shift/actions/workflows/ci.yml)

Shift collecte des offres d'emploi, les note face à un profil, puis adapte le CV et la lettre de motivation à l'offre choisie. Un LLM rédige ; du code refuse les nombres, technologies et noms qu'il ne retrouve pas dans les sources citées ; l'utilisateur relit et valide. Rien n'est envoyé à sa place.

**Pile** : TypeScript strict, Next.js 16, NestJS 12, PostgreSQL et pgvector, Redis et BullMQ, Prisma 7, Zod 4, Playwright, Turborepo.

## Lancer

Avec Docker et Git seulement :

```bash
git clone https://github.com/Sofianedevv/Shift.git && cd Shift
cp .env.example .env
echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env
docker compose --profile app up --build --wait
```

Ouvrir http://127.0.0.1:3100 : les offres se lisent sans compte. Après inscription, remplir son profil (saisie ou CV en PDF), trier les offres, puis en ouvrir une pour adapter le CV. Le worker collecte aussitôt de vraies offres auprès des sources qui ne demandent pas de clé.

La collecte et le score fonctionnent sans clé OpenAI. La rédaction et la similarité sémantique demandent `OPENAI_API_KEY` dans `.env` : ces appels sont payants. Ils transmettent à OpenAI les offres qui respectent les critères de recherche, les faits du profil et le texte d'un CV importé. Du code en retire d'abord les coordonnées, mais peut manquer une forme inhabituelle.

## Architecture

```mermaid
flowchart LR
  B[Navigateur] --> W[Web<br/>Next.js]
  W -->|HTTP, schémas Zod partagés| A[API<br/>NestJS]
  A -->|écrit l'état| P[(PostgreSQL<br/>pgvector)]
  A -->|identifiants seulement| R[(Redis<br/>BullMQ)]
  R --> K[Worker<br/>NestJS]
  K -->|écrit les résultats| P
  K --> S[Sources d'offres]
  K --> O[OpenAI]
  K --> C[Chromium<br/>PDF]
```

L'API confie tout travail long au worker. Le worker, second point d'entrée du même code, collecte, note, rédige et imprime. L'interface lit l'avancement dans PostgreSQL, seule source de vérité.

## Choix techniques

| Choix                                              | Pourquoi                                                                                                                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo, schémas Zod dans `packages/shared`       | Un seul contrat valide les entrées de l'API et type le web ([ADR-001](docs/adr/001-monorepo.md))                                                                                                  |
| API et worker séparés, reliés par BullMQ           | Un LLM lent ou un pic de collecte ne ralentit pas les requêtes. Un job interrompu est repris, et seule la dernière exécution peut écrire son résultat ([ADR-002](docs/adr/002-api-et-workers.md)) |
| Score calculé par du code, sans LLM                | Chaque critère affiche son motif. Gratuit sans clé ; avec une clé, des embeddings affinent le critère « Compétences » ([ADR-003](docs/adr/003-anti-hallucination.md#score-de-correspondance))     |
| pgvector plutôt qu'une base vectorielle dédiée     | Offres et embeddings restent dans la même base et les mêmes requêtes                                                                                                                              |
| CV composé, imprimé par Chromium depuis un gabarit | Même contenu, même mise en page, texte lisible par un logiciel de tri de CV ([ADR-004](docs/adr/004-pdf-deterministe.md))                                                                         |

## Garde-fou contre les hallucinations

Demander à un LLM de ne rien inventer ne garantit rien. Shift traite donc sa réponse comme une donnée non fiable, qu'il compose un nouveau CV ou réécrive des passages du CV importé :

1. **Des faits numérotés.** Le modèle reçoit le profil sous forme de faits identifiés. Dans le CV, les champs employeur, dates et diplômes ne sont pas remplis par le modèle.
2. **Des phrases sourcées.** Chaque phrase sur le candidat cite les faits qui la justifient.
3. **Un contrôle par du code.** Un nombre, une technologie ou un nom absent des faits cités fait refuser la réponse.
4. **Deux relances au plus.** Le modèle reçoit la liste de ses erreurs. S'il échoue encore, un CV composé par Shift est rejeté ; dans un CV importé, chaque passage refusé garde son texte d'origine, et le dossier est rejeté si rien n'est accepté.
5. **Une validation humaine.** L'utilisateur relit chaque phrase à côté de sa source. Seule une révision validée entre dans la file d'envoi. Choisir d'envoyer son propre CV tel quel vaut validation.

Exemple : l'offre demande Kafka, que le profil ne contient pas.

| Réponse du modèle, source `exp-1`                         | Verdict                          |
| --------------------------------------------------------- | -------------------------------- |
| « Développement de services TypeScript avec **Kafka**. »  | Refusée, renvoyée au modèle      |
| « Développement de services TypeScript avec PostgreSQL. » | Acceptée, soumise à la relecture |

Ce scénario est [testé de bout en bout](apps/web/e2e/applications.e2e.ts). **Limite connue** : une exagération sans chiffre ni nom (« a participé à » devenu « a dirigé ») échappe au contrôle ; la relecture sert à la repérer. L'[ADR-003](docs/adr/003-anti-hallucination.md#ce-que-ce-contrôle-ne-détecte-pas) liste les autres cas.

## Qualité et sécurité

- **CI** : format, lint typé, types, tests unitaires, build, puis tests E2E dans Chromium avec de vrais PostgreSQL et Redis. Un échec E2E publie la trace et la capture d'écran.
- **Entrées** : Zod valide les requêtes HTTP, les jobs, les réponses des services externes et du LLM, et les variables d'environnement au démarrage.
- **Comptes** : mots de passe hachés avec Argon2id, session en cookies `HttpOnly`, jeton de renouvellement à usage unique ([ADR-005](docs/adr/005-authentification.md)).
- **HTTP** : Helmet et limite de débit sur l'API, en-têtes de sécurité sur le web.
- **Données personnelles** : ni CV ni coordonnées dans les journaux ou dans Redis.

## Développer

Prérequis : Node.js 22.14, Corepack, Docker.

```bash
corepack enable && pnpm install
pnpm --filter @shift/api exec playwright install --only-shell chromium
cp .env.example .env
echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env
pnpm infra:up && pnpm db:migrate
pnpm dev
```

`pnpm test` lance les tests unitaires, `pnpm test:e2e` les tests E2E. Ces derniers utilisent leur propre base, n'appellent ni OpenAI ni les sources d'offres, et enregistrent une capture de chaque page dans `artifacts/ui-check/`.

Pages, routes et sources de collecte : [référence](docs/reference.md).

## Déployer

Après une CI réussie sur `main`, [`deploy.yml`](.github/workflows/deploy.yml) publie trois images sur GHCR : `shift-api`, `shift-worker` et `shift-web`. Il ne met aucun serveur à jour. Sur un serveur, avec `docker-compose.yml` et un `.env` qui contient un `POSTGRES_PASSWORD` changé (lettres et chiffres seulement), un `JWT_SECRET` propre au serveur et l'adresse publique dans `WEB_ORIGIN` :

```bash
docker login ghcr.io   # inutile si les paquets sont publics
docker compose --profile app pull
docker compose --profile app up --no-build --wait
```

- **Placer un proxy HTTPS devant le web**, qui transmet `X-Forwarded-For`. Le port web n'écoute que sur `127.0.0.1` : sans HTTPS, mots de passe et sessions circuleraient en clair.
- **Les comptes créés avant l'authentification n'ont pas de mot de passe** et restent fermés. En donner un, ou remplacer un mot de passe oublié : `docker compose --profile app exec api node dist/set-password.js adresse@exemple.fr`, ou en développement `pnpm --filter @shift/api set-password adresse@exemple.fr`.
- **L'API et le worker partagent un volume** pour les PDF. Railway et Fly.io ne partagent pas un volume entre services : un VPS convient aujourd'hui, ces plateformes demanderont un stockage objet.

## Feuille de route V2

1. Vérification de l'adresse e-mail et mot de passe oublié en libre-service.
2. PDF dans un stockage objet, pour déployer l'API et le worker séparément.
3. Modification manuelle d'une phrase, avec les mêmes contrôles affichés en avertissements.
4. Mesure du taux de détection du garde-fou sur un jeu d'exemples piégés.

## Données tierces

Les filtres par pays, région et ville s'appuient sur [GeoNames](https://www.geonames.org/) (licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), réduit par `apps/api/assets/build-places.mjs` dans `apps/api/assets/places.tsv`.
