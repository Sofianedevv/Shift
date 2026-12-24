# Shift

Agrégateur d'offres d'emploi : correspondance sémantique, adaptation de CV et de lettre de motivation à partir de faits vérifiés, file « Prêt à envoyer » validée par l'utilisateur.

> État : socle technique. Les fonctionnalités métier ne sont pas encore développées.

## Démarrer

Prérequis : Node.js 22.14 ou plus récent, Corepack, Docker.

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm infra:up
pnpm dev
```

- Web : http://localhost:3100
- API : http://localhost:3101/health

## Décisions d'architecture

- [ADR-001 : monorepo](docs/adr/001-monorepo.md)
- [ADR-002 : API synchrone et workers asynchrones](docs/adr/002-api-et-workers.md)
- [ADR-003 : stratégie anti-hallucination](docs/adr/003-anti-hallucination.md)
- [ADR-004 : génération PDF déterministe](docs/adr/004-pdf-deterministe.md)
