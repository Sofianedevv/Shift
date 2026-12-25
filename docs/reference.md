# Référence

Pages, routes HTTP et sources de collecte. Présentation et démarrage : [README](../README.md).

## Interface

| Page           | Rôle                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`            | Accueil : candidatures envoyées, dont celles des 7 derniers jours, étapes à faire, meilleures offres à trier et candidatures récentes                              |
| `/profile`     | Ouvre ou crée le profil à partir d'une adresse e-mail, puis l'édite par sections ; montre ce que le score y lit ; import d'un CV en PDF, conservé tel quel         |
| `/jobs`        | Offres classées par score, par étape (recommandées, à préparer, prêtes, envoyées, écartées), avec filtres et recherche ; détail à côté de la liste, tri au clavier |
| `/jobs/[id]`   | Dossier d'une offre : CV importé optimisé ou tel quel, ou autre CV ; relecture phrase par phrase face à l'offre annotée                                            |
| `/jobs/import` | Import d'une offre, par son adresse ou par son texte                                                                                                               |
| `/queue`       | Dossiers validés : ce qui est prêt, PDF, message et réponses à copier, passage à « envoyée » et annulation                                                         |

Le navigateur ne parle qu'à Next, qui appelle l'API.

Le thème suit celui du système ; le choix « Clair » ou « Sombre », en bas de la navigation, est gardé dans un cookie.

## API

| Route                              | Effet                                                                                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                      | État de PostgreSQL et Redis ; `503` si l'un manque                                                                                                                                     |
| `POST /profiles`                   | Crée un utilisateur et son profil                                                                                                                                                      |
| `POST /profiles/lookup`            | Retrouve un profil : `{"email":…}`                                                                                                                                                     |
| `POST /profiles/resume-imports`    | Lit un CV : corps PDF brut en `application/pdf`, 5 Mo au plus                                                                                                                          |
| `GET /profiles/resume-imports/:id` | Suivi, puis brouillon de profil ; effacé après une heure                                                                                                                               |
| `GET /profiles/:userId`            | Dernière version du profil                                                                                                                                                             |
| `PUT /profiles/:userId`            | Ajoute une version                                                                                                                                                                     |
| `PUT /profiles/:userId/resume`     | Conserve un CV à la place du précédent : `?fileName=…`, corps PDF brut                                                                                                                 |
| `GET /profiles/:userId/resume`     | CV conservé, en PDF                                                                                                                                                                    |
| `DELETE /profiles/:userId`         | Efface l'utilisateur et ses versions ; `409` s'il a des candidatures                                                                                                                   |
| `GET /jobs?userId=…`               | Offres classées d'une étape : `status` vaut `NEW` (par défaut), `TO_PREPARE`, `READY`, `SENT` ou `DISCARDED` ; filtres `q`, `minScore`, `remote`, `contract`, `stack`, `place`, `page` |
| `GET /jobs/overview?userId=…`      | Offres à trier, dossiers prêts ou à terminer, offres de la liste sans dossier, date de la dernière collecte                                                                            |
| `GET /jobs/:id?userId=…`           | Offre annotée                                                                                                                                                                          |
| `PUT /jobs/:id/triage`             | Trie une offre : `{"userId":…,"decision":"KEPT"}`, `"PASSED"`, `"APPLIED"` (déjà postulé) ou `null`                                                                                    |
| `POST /jobs/import`                | Importe une offre : `{"type":"text","offer":…}` ou `{"type":"url","url":…}`                                                                                                            |
| `POST /jobs/sync`                  | Collecte toutes les sources et rend `{fetched, inserted, skippedDuplicates, errorsBySource}` ; `429` avant une minute                                                                  |
| `POST /jobs/ingestions`            | Lance la collecte d'une source : `{"source":"nom"}`                                                                                                                                    |
| `GET /jobs/ingestions/:id`         | Suivi d'une collecte ou d'un import par URL                                                                                                                                            |
| `POST /applications`               | Adapte le CV à une offre : `{"userId":…,"jobOfferId":…}` ; `422` si le pré-filtre l'écarte                                                                                             |
| `GET /applications?userId=…`       | Dossiers validés ou envoyés                                                                                                                                                            |
| `GET /applications/sent?userId=…`  | Candidatures envoyées ou déclarées, avec leur date, les plus récentes d'abord                                                                                                          |
| `PATCH /applications/:id`          | Valide une révision, la marque envoyée, ou annule cet envoi : `{"status":…,"revisionId":…}` ; `409` si elle est remplacée, refusée ou sans PDF                                         |
| `GET /applications/:id/letter`     | PDF de la lettre de la dernière révision ; `404` sans lettre                                                                                                                           |
| `GET /applications/:id/pdf`        | PDF de la dernière révision                                                                                                                                                            |
| `GET /applications/:id`            | État, contenu, alertes et PDF de la dernière révision                                                                                                                                  |

`resume` choisit le CV : `"OPTIMIZED"` réécrit le CV importé pour l'offre en gardant sa mise en page, `"IMPORTED"` l'envoie tel quel, sans génération, et `"TAILORED"` (par défaut) en compose un autre. `"forceCoverLetter": true` demande une lettre même si l'offre n'en réclame pas.

L'API n'authentifie pas encore les utilisateurs : elle n'écoute que sur `127.0.0.1`, sauf dans son conteneur, dont le port n'est pas publié.

Chaque route accepte 300 requêtes par minute et par adresse IP ; `POST /applications`, `POST /profiles/lookup` et `POST /profiles/resume-imports` en acceptent 10. `POST /jobs/sync` n'en accepte qu'une, tous clients confondus. Au-delà, la réponse est `429`. Le navigateur passe par Next : ses visiteurs partagent donc la même limite.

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
