# Référence

Pages, routes HTTP et sources de collecte. Présentation et démarrage : [README](../README.md).

## Interface

| Page                  | Rôle                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                   | Accueil : candidatures envoyées, dont celles des 7 derniers jours, étapes à faire, meilleures offres à trier et candidatures récentes                                                                                                                                                                                                                                                                                 |
| `/profile`            | Édite le profil par sections ; montre ce que le score y lit ; import d'un CV en PDF, conservé tel quel. À la première connexion, un parcours guidé le remplace : importer le CV, choisir contrat et ville, voir ses offres                                                                                                                                                                                            |
| `/login`, `/register` | Connexion et inscription en accès direct, en modale devant la présentation ; `?next=/chemin` y ramène ensuite. Ailleurs, la modale s'ouvre devant la page en cours                                                                                                                                                                                                                                                    |
| `/jobs`               | Ouverte aux visiteurs, sans score ni étape. Une fois connecté : offres classées par score, par étape (recommandées, à préparer, prêtes, envoyées, écartées), avec filtres et recherche. Les recommandées se trient carte par carte : glisser à gauche (ou `←`) met en favori, dans « à préparer », à droite (ou `→`) écarte, un clic ouvre le détail et les choix de CV. Aux autres étapes, détail à côté de la liste |
| `/jobs/[id]`          | Offre, ouverte aux visiteurs. Une fois connecté : dossier d'une offre : CV importé optimisé ou tel quel, ou autre CV ; relecture phrase par phrase face à l'offre annotée                                                                                                                                                                                                                                             |
| `/jobs/import`        | Import d'une offre, par son adresse ou par son texte                                                                                                                                                                                                                                                                                                                                                                  |
| `/queue`              | Dossiers validés : ce qui est prêt, PDF, message et réponses à copier, passage à « envoyée » et annulation                                                                                                                                                                                                                                                                                                            |

Le navigateur ne parle qu'à Next, qui appelle l'API et lui transmet les cookies de session. `/profile`, `/queue` et `/jobs/import` renvoient un visiteur vers `/login`.

Le thème suit celui du système ; le choix « Clair » ou « Sombre », en bas de la navigation, est gardé dans un cookie.

## API

Toute route exige une session (`401` sinon), sauf `GET /health`, `GET /jobs`, `GET /jobs/:id` et les routes `/auth` autres que `me`. Les données sont toujours celles de l'utilisateur connecté.

| Route                             | Effet                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`                     | État de PostgreSQL et Redis ; `503` si l'un manque                                                                                                                                                                                                                                                                                         |
| `POST /auth/register`             | Crée un compte et ouvre sa session : `{"fullName":…,"email":…,"password":…}` ; `409` si l'adresse est prise                                                                                                                                                                                                                                |
| `POST /auth/login`                | Ouvre une session : `{"email":…,"password":…}` ; pose les cookies `shift_access` et `shift_refresh`                                                                                                                                                                                                                                        |
| `POST /auth/refresh`              | Échange le jeton de renouvellement contre une nouvelle paire                                                                                                                                                                                                                                                                               |
| `POST /auth/logout`               | Révoque la session et efface les cookies                                                                                                                                                                                                                                                                                                   |
| `GET /auth/me`                    | Compte connecté                                                                                                                                                                                                                                                                                                                            |
| `POST /profile/resume-imports`    | Lit un CV : corps PDF brut en `application/pdf`, 5 Mo au plus                                                                                                                                                                                                                                                                              |
| `GET /profile/resume-imports/:id` | Suivi, puis brouillon de profil ; effacé après une heure                                                                                                                                                                                                                                                                                   |
| `GET /profile`                    | Dernière version du profil                                                                                                                                                                                                                                                                                                                 |
| `PUT /profile`                    | Crée le profil, ou ajoute une version                                                                                                                                                                                                                                                                                                      |
| `PUT /profile/resume`             | Conserve un CV à la place du précédent : `?fileName=…`, corps PDF brut                                                                                                                                                                                                                                                                     |
| `GET /profile/resume`             | CV conservé, en PDF                                                                                                                                                                                                                                                                                                                        |
| `DELETE /profile`                 | Efface le compte et ses versions ; `409` s'il a des candidatures                                                                                                                                                                                                                                                                           |
| `GET /jobs`                       | Visiteur ou compte sans profil : offres les plus récentes, sans `match`. Sinon, offres classées d'une étape : `status` vaut `NEW` (par défaut), `TO_PREPARE`, `READY`, `SENT` ou `DISCARDED` ; filtres `q`, `minScore`, `remote`, `contract`, `stack`, `place`, `page`. `counts` donne le nombre d'offres de chaque étape avec ces filtres |
| `GET /jobs/overview`              | Offres à trier, dossiers prêts ou à terminer, offres de la liste sans dossier, date de la dernière collecte                                                                                                                                                                                                                                |
| `GET /jobs/:id`                   | Offre ; annotée, avec score et dossier, une fois connecté                                                                                                                                                                                                                                                                                  |
| `PUT /jobs/:id/triage`            | Trie une offre : `{"decision":"KEPT"}`, `"PASSED"`, `"APPLIED"` (déjà postulé) ou `null`                                                                                                                                                                                                                                                   |
| `POST /jobs/import`               | Importe une offre : `{"type":"text","offer":…}` ou `{"type":"url","url":…}`                                                                                                                                                                                                                                                                |
| `POST /jobs/sync`                 | Collecte toutes les sources et rend `{fetched, inserted, skippedDuplicates, errorsBySource}` ; `429` avant une minute                                                                                                                                                                                                                      |
| `POST /jobs/ingestions`           | Lance la collecte d'une source : `{"source":"nom"}`                                                                                                                                                                                                                                                                                        |
| `GET /jobs/ingestions/:id`        | Suivi d'une collecte ou d'un import par URL                                                                                                                                                                                                                                                                                                |
| `POST /applications`              | Adapte le CV à une offre : `{"jobOfferId":…}` ; `422` si le pré-filtre l'écarte                                                                                                                                                                                                                                                            |
| `GET /applications`               | Dossiers validés ou envoyés                                                                                                                                                                                                                                                                                                                |
| `GET /applications/sent`          | Candidatures envoyées ou déclarées, avec leur date, les plus récentes d'abord                                                                                                                                                                                                                                                              |
| `PATCH /applications/:id`         | Valide une révision, la marque envoyée, ou annule cet envoi : `{"status":…,"revisionId":…}` ; `409` si elle est remplacée, refusée ou sans PDF                                                                                                                                                                                             |
| `GET /applications/:id/letter`    | PDF de la lettre de la dernière révision ; `404` sans lettre                                                                                                                                                                                                                                                                               |
| `GET /applications/:id/pdf`       | PDF de la dernière révision                                                                                                                                                                                                                                                                                                                |
| `GET /applications/:id`           | État, contenu, alertes et PDF de la dernière révision                                                                                                                                                                                                                                                                                      |

`resume` choisit le CV : `"OPTIMIZED"` réécrit le CV importé pour l'offre en gardant sa mise en page, `"IMPORTED"` l'envoie tel quel, sans génération, et `"TAILORED"` (par défaut) en compose un autre. `design` choisit la présentation de ce CV et de sa lettre : `"CLASSIC"` (par défaut), `"MODERN"` ou `"EDITORIAL"`. `"forceCoverLetter": true` demande une lettre même si l'offre n'en réclame pas.

L'API n'écoute que sur `127.0.0.1`, sauf dans son conteneur, dont le port n'est pas publié.

Chaque route accepte 300 requêtes par minute et par adresse IP ; `POST /auth/login`, `POST /auth/register`, `POST /applications` et `POST /profile/resume-imports` en acceptent 10. Connexion et inscription sont aussi limitées à 5 par minute et par adresse e-mail, quelle que soit l'adresse IP. `POST /jobs/sync` n'en accepte qu'une, tous clients confondus. Au-delà, la réponse est `429`. Next transmet l'adresse IP de chaque visiteur dans `X-Forwarded-For`.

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
