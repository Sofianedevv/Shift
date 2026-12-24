# ADR-001 : Monorepo pnpm et Turborepo

- Statut : accepté
- Date : 2026-12-24

## Contexte

Le projet comprend une interface Next.js et une API NestJS qui échangent les mêmes données : offres, CV, états de candidature. Si chaque application décrit ces données de son côté, les deux descriptions finissent par diverger, et l'erreur n'apparaît qu'à l'exécution.

## Décision

Un seul dépôt, géré par les workspaces pnpm, avec trois paquets :

| Paquet            | Rôle                                           | Peut importer     |
| ----------------- | ---------------------------------------------- | ----------------- |
| `apps/web`        | Interface Next.js (App Router)                 | `packages/shared` |
| `apps/api`        | API NestJS, puis workers (voir ADR-002)        | `packages/shared` |
| `packages/shared` | Schémas Zod et types déduits, communs aux deux | aucun des deux    |

- Un contrat d'échange est un schéma Zod dans `packages/shared`. L'API l'utilise pour valider, le web pour typer et relire les réponses.
- `packages/shared` est compilé en JavaScript ESM dans `dist/`. Les applications l'utilisent comme un paquet ordinaire, sans configuration particulière.
- Turborepo ordonne les tâches (`shared` est compilé avant ses consommateurs) et met leurs résultats en cache.
- La configuration TypeScript et ESLint est unique, à la racine. Chaque paquet n'ajoute que ce qui lui est propre.
- Les versions communes sont fixées une fois, dans le `catalog` de `pnpm-workspace.yaml`.

### Versions retenues volontairement en retrait

| Outil      | Version | Raison                                                                                     |
| ---------- | ------- | ------------------------------------------------------------------------------------------ |
| TypeScript | 6.0     | `typescript-eslint` 8.77 et `eslint-config-next` 16.5 exigent une version inférieure à 6.1 |
| pnpm       | 11      | Le Corepack 0.31 livré avec Node 22.14 ne sait pas lancer pnpm 12                          |

## Alternatives écartées

- **Deux dépôts et un paquet publié sur npm** : chaque changement de contrat demanderait une publication et deux mises à jour, sans bénéfice pour une petite équipe.
- **pnpm sans Turborepo** : possible, mais il faudrait gérer à la main l'ordre des tâches et se passer du cache.
- **Paquets `config-eslint` et `config-typescript` séparés** : deux fichiers à la racine suffisent pour trois paquets.

## Conséquences

- Un changement de contrat et ses deux adaptations tiennent dans un seul commit, vérifié par le compilateur.
- `packages/shared` doit être compilé avant toute vérification ; Turborepo s'en charge, mais lancer `tsc` seul dans une application échoue si `dist/` manque.
- `packages/shared` peut devenir un fourre-tout. Règle : un élément n'y entre que s'il décrit un échange entre applications ou s'il sert à au moins deux d'entre elles.
