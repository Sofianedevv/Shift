# Shift

Agrégateur d'offres d'emploi : correspondance sémantique, adaptation de CV et de lettre de motivation à partir de faits vérifiés, file « Prêt à envoyer » validée par l'utilisateur.

> État : collecte des offres, CV maître, pré-filtre, score de correspondance, adaptation du CV et de la lettre, export PDF du CV, interface de relecture et de suivi. La modification manuelle d'une phrase et l'envoi automatique ne sont pas développés.

## Démarrer

Prérequis : Node.js 22.14 ou plus récent, Corepack, Docker.

```bash
corepack enable
pnpm install
pnpm --filter @shift/api exec playwright install --only-shell chromium
cp .env.example .env
pnpm infra:up
pnpm db:migrate
pnpm dev
```

- Web : http://localhost:3100
- API : http://localhost:3101/health

Si `API_PORT` change, indiquer l'adresse au web dans `apps/web/.env.local` : `API_URL=http://127.0.0.1:<port>`.

`pnpm dev` lance aussi le worker, qui lit les files Redis (ADR-002).

Renseigner `OPENAI_API_KEY` dans `.env` pour les embeddings et la rédaction. Dès lors, le worker envoie à OpenAI les offres retenues par le pré-filtre et les faits du CV maître, sans les coordonnées ; ces appels sont payants. Sans clé, la collecte et le score fonctionnent, sans similarité sémantique.

## Tests

`pnpm test` lance les tests unitaires. `pnpm test:e2e` construit l'application et la pilote dans Chromium, avec PostgreSQL et Redis démarrés ; il utilise sa propre base `shift_e2e` et n'appelle ni OpenAI ni les sources d'offres.

## Interface

| Page         | Rôle                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/profile`   | Ouvre ou crée le CV maître à partir d'une adresse e-mail, puis l'édite ; contrats et villes recherchés en tête de page ; import d'un CV en PDF, conservé tel quel |
| `/jobs`      | Offres à trier, en pile de cartes : à droite ou cœur pour garder, à gauche ou croix pour passer, clic pour ouvrir                                                 |
| `/jobs/list` | Toutes les offres classées par score, avec filtres et détail des critères                                                                                         |
| `/saved`     | Offres gardées et dossiers en préparation                                                                                                                         |
| `/jobs/[id]` | Offre annotée ; CV importé optimisé ou tel quel, ou autre CV ; relecture phrase par phrase                                                                        |
| `/queue`     | Dossiers validés : PDF, message et réponses à copier, passage à « envoyée »                                                                                       |

Le navigateur ne parle qu'à Next, qui appelle l'API. Next n'écoute lui aussi que sur `127.0.0.1`.

## API

| Route                              | Effet                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`                      | État de PostgreSQL et Redis ; `503` si l'un manque                                                                       |
| `POST /profiles`                   | Crée un utilisateur et son CV maître                                                                                     |
| `POST /profiles/lookup`            | Retrouve un profil : `{"email":…}`                                                                                       |
| `POST /profiles/resume-imports`    | Lit un CV : corps PDF brut en `application/pdf`, 5 Mo au plus                                                            |
| `GET /profiles/resume-imports/:id` | Suivi, puis brouillon de profil ; effacé après une heure                                                                 |
| `GET /profiles/:userId`            | Dernière version du CV maître                                                                                            |
| `PUT /profiles/:userId`            | Ajoute une version                                                                                                       |
| `PUT /profiles/:userId/resume`     | Conserve un CV à la place du précédent : `?fileName=…`, corps PDF brut                                                   |
| `GET /profiles/:userId/resume`     | CV conservé, en PDF                                                                                                      |
| `DELETE /profiles/:userId`         | Efface l'utilisateur et ses versions ; `409` s'il a des candidatures                                                     |
| `GET /jobs?userId=…`               | Offres classées ; filtres `status`, `minScore`, `remote`, `stack`, `place`, `page`                                       |
| `GET /jobs/:id?userId=…`           | Offre annotée                                                                                                            |
| `PUT /jobs/:id/triage`             | Garde ou passe une offre : `{"userId":…,"decision":"KEPT"}`, `"PASSED"` ou `null`                                        |
| `POST /jobs/import`                | Importe une offre : `{"type":"text","offer":…}` ou `{"type":"url","url":…}`                                              |
| `POST /jobs/sync`                  | Collecte toutes les sources et rend `{fetched, inserted, skippedDuplicates, errorsBySource}` ; `429` avant une minute    |
| `POST /jobs/ingestions`            | Lance la collecte d'une source : `{"source":"nom"}`                                                                      |
| `GET /jobs/ingestions/:id`         | Suivi d'une collecte ou d'un import par URL                                                                              |
| `POST /applications`               | Adapte le CV à une offre : `{"userId":…,"jobOfferId":…}` ; `422` si le pré-filtre l'écarte                               |
| `GET /applications?userId=…`       | Dossiers validés ou envoyés                                                                                              |
| `PATCH /applications/:id`          | Valide ou marque envoyée une révision : `{"status":…,"revisionId":…}` ; `409` si elle est remplacée, refusée ou sans PDF |
| `GET /applications/:id/pdf`        | PDF de la dernière révision                                                                                              |
| `GET /applications/:id`            | État, contenu, alertes et PDF de la dernière révision                                                                    |

`resume` choisit le CV : `"OPTIMIZED"` réécrit le CV importé pour l'offre en gardant sa mise en page, `"IMPORTED"` l'envoie tel quel, sans génération, et `"TAILORED"` (par défaut) en compose un autre. `"forceCoverLetter": true` demande une lettre même si l'offre n'en réclame pas.

L'API n'authentifie pas encore les utilisateurs : elle n'écoute que sur `127.0.0.1`.

L'import par URL lit les pages qui décrivent leur offre au format schema.org `JobPosting`.

### Sources de collecte

| Source                               | Activation                                                        |
| ------------------------------------ | ----------------------------------------------------------------- |
| `france-travail`                     | `FRANCE_TRAVAIL_CLIENT_ID` et `FRANCE_TRAVAIL_CLIENT_SECRET`      |
| `adzuna`                             | `ADZUNA_APP_ID` et `ADZUNA_APP_KEY`                               |
| `arbeitnow`                          | Active sans clé ; `ARBEITNOW_ENABLED=false` l'ignore              |
| `greenhouse-…`, `lever-…`, `ashby-…` | Une par entreprise de `apps/api/src/jobs/config/ats-sources.json` |
| Flux RSS ou JSON                     | `JOB_SOURCES`                                                     |

Une source sans clé est ignorée avec un avertissement au démarrage. Le worker les collecte toutes à son premier lancement, puis toutes les `JOB_SYNC_INTERVAL_HOURS` heures ; `0` arrête cette collecte automatique. `pnpm seed` lance une collecte sans démarrer l'application.

Adzuna ne fournit qu'un extrait de chaque description : le score de ces offres repose sur moins d'éléments.

`JOB_SOURCES` contient un tableau JSON. Une source `xml` lit par défaut un flux RSS ; `fields` associe un champ de l'offre au chemin de sa valeur.

```json
[
  { "name": "mon-flux", "format": "xml", "url": "https://exemple.fr/offres.rss" },
  {
    "name": "mon-api",
    "format": "json",
    "url": "https://exemple.fr/api/offres",
    "itemsPath": "data.jobs",
    "fields": {
      "externalId": "id",
      "title": "name",
      "company": "org.name",
      "descriptionRaw": "body"
    }
  }
]
```

## Décisions d'architecture

- [ADR-001 : monorepo](docs/adr/001-monorepo.md)
- [ADR-002 : API synchrone et workers asynchrones](docs/adr/002-api-et-workers.md)
- [ADR-003 : stratégie anti-hallucination](docs/adr/003-anti-hallucination.md)
- [ADR-004 : génération PDF déterministe](docs/adr/004-pdf-deterministe.md)

## Données tierces

Les filtres par pays, région et ville s'appuient sur [GeoNames](https://www.geonames.org/) (licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), réduit par `apps/api/assets/build-places.mjs` dans `apps/api/assets/places.tsv`.
