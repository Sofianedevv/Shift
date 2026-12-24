# Shift

Agrégateur d'offres d'emploi : correspondance sémantique, adaptation de CV et de lettre de motivation à partir de faits vérifiés, file « Prêt à envoyer » validée par l'utilisateur.

> État : API de collecte des offres, CV maître et pré-filtre. L'interface, la correspondance sémantique et l'adaptation des CV ne sont pas encore développées.

## Démarrer

Prérequis : Node.js 22.14 ou plus récent, Corepack, Docker.

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm infra:up
pnpm db:migrate
pnpm dev
```

- Web : http://localhost:3100
- API : http://localhost:3101/health

`pnpm dev` lance aussi le worker, qui lit les files Redis (ADR-002).

## API

| Route                      | Effet                                                                       |
| -------------------------- | --------------------------------------------------------------------------- |
| `GET /health`              | État de PostgreSQL et Redis ; `503` si l'un manque                          |
| `POST /profiles`           | Crée un utilisateur et son CV maître                                        |
| `GET /profiles/:userId`    | Dernière version du CV maître                                               |
| `PUT /profiles/:userId`    | Ajoute une version                                                          |
| `DELETE /profiles/:userId` | Efface l'utilisateur et ses versions ; `409` s'il a des candidatures        |
| `POST /jobs/import`        | Importe une offre : `{"type":"text","offer":…}` ou `{"type":"url","url":…}` |
| `POST /jobs/ingestions`    | Lance la collecte d'une source : `{"source":"nom"}`                         |
| `GET /jobs/ingestions/:id` | Suivi d'une collecte ou d'un import par URL                                 |

L'API n'authentifie pas encore les utilisateurs : elle n'écoute que sur `127.0.0.1`.

L'import par URL lit les pages qui décrivent leur offre au format schema.org `JobPosting`.

### Sources de collecte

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
