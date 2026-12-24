# ADR-002 : API synchrone et workers asynchrones

- Statut : accepté ; mis en œuvre
- Date : 2026-12-24

## Contexte

Collecter des offres, calculer des embeddings (représentations numériques d'un texte, comparables entre elles), appeler un LLM et produire un PDF prennent de quelques secondes à plusieurs minutes. Ces traitements dépendent de services externes lents ou limités en débit. Les exécuter pendant une requête HTTP bloquerait l'utilisateur et perdrait le travail à chaque redémarrage.

## Décision

Deux processus distincts, issus du même code `apps/api` :

- **API** : valide la demande, écrit en base, ajoute un job à la file, répond `202` avec l'identifiant du traitement. Elle n'appelle ni LLM ni navigateur.
- **Worker** : démarré par `NestFactory.createApplicationContext`, sans serveur HTTP. Il consomme les files BullMQ et écrit les résultats en base.

Redis transporte les jobs. PostgreSQL reste la seule source de vérité : l'interface lit l'état d'un traitement en base, par interrogation régulière de l'API, jamais dans Redis.

### Règles pour chaque job

1. **Données minimales.** Un job contient des identifiants, jamais un CV, une lettre ou une coordonnée : BullMQ stocke ces données en clair dans Redis.
2. **Validation.** Le worker valide les données du job avec un schéma Zod avant de les utiliser.
3. **Rejouable.** Un job peut être livré plusieurs fois. Avant tout appel externe, le worker prend le traitement par une mise à jour atomique en base (`pending` vers `running`) qui enregistre un jeton d'exécution. Si la prise échoue, il s'arrête. Il n'écrit le résultat que si son jeton est encore valide.
4. **Échecs visibles.** Les erreurs temporaires sont retentées avec un délai croissant et un nombre maximal d'essais. Pour cela, le traitement repasse à `pending` entre deux essais. Ensuite, il passe à l'état `failed` en base, avec un motif affichable. Un refus de contenu n'est pas une erreur temporaire : il n'est jamais retenté par BullMQ.
5. **Nettoyage.** Les jobs terminés sont supprimés automatiquement de Redis ; l'historique utile est en base.

### Traitements orphelins

La base et Redis peuvent diverger dans deux cas. Une tâche planifiée du worker les répare :

- **`pending` sans job** : Redis est tombé entre l'écriture en base et l'ajout à la file. Le traitement est remis en file. S'il y était déjà, la prise atomique de la règle 3 évite un second appel au LLM.
- **`running` sans worker** : le worker a été tué. Un worker actif renouvelle régulièrement `heartbeat_at` ; quand cette date expire, le traitement repasse à `pending`, ce qui invalide l'ancien jeton. Un compteur d'essais en base, commun à toutes les reprises, le fait passer à `failed` une fois le maximum atteint.

### Configuration de Redis

- `maxmemory-policy noeviction` : BullMQ ne fonctionne pas correctement si Redis supprime des clés.
- AOF (journal des écritures sur disque) activé, pour conserver les jobs après un redémarrage.
- Côté API, une coupure de Redis doit échouer vite (`enableOfflineQueue: false`). Côté worker, la reconnexion est attendue sans limite (`maxRetriesPerRequest: null`).
- À l'arrêt, le worker termine ses jobs en cours avant de quitter (`enableShutdownHooks`).

## Alternatives écartées

- **Traitement dans le processus de l'API** : une génération de PDF ou un pic de collecte ralentirait toutes les requêtes, et les deux charges ne pourraient pas évoluer séparément.
- **Application `apps/worker` séparée** : elle partagerait presque tous les modules métier avec l'API. Deux points d'entrée suffisent.
- **File dans PostgreSQL** : éviterait Redis et le problème de double écriture. Écartée car BullMQ sur Redis fournit délais, limites de débit et reprises, avec une intégration NestJS maintenue. À reconsidérer si Redis ne sert qu'à cela et que son exploitation pèse.

## Conséquences

- Deux processus à déployer et à surveiller, plus Redis.
- L'interface doit représenter les états du traitement : `pending`, `running`, `succeeded` et `failed`. Ils sont distincts de l'état du document produit, qui peut être `rejected` alors que le traitement a réussi (ADR-003).
- Le point d'entrée du worker est `apps/api/src/worker.ts`.
- La génération et le rendu PDF renouvellent `updatedAt` chaque minute, qui tient lieu de `heartbeat_at` ; un traitement `running` muet depuis 5 minutes est repris. La collecte ne le renouvelle pas : ses délais réseau la limitent à moins de 2 minutes.
- `POST /jobs/sync` fait exception au `202` : l'API crée une collecte par source, puis lit la base jusqu'à leur fin, 90 secondes au plus, pour rendre un bilan. Le worker fait toujours le travail.
- Le pré-filtre n'a pas d'état en base : une offre sans résultat pour un profil est « à faire ». Il n'appelle aucun service externe et peut être relancé sans effet.
- Le score suit la même règle, avec une prise en base (`claimedAt`) avant chaque appel payant. Seules les 30 offres les plus proches de chaque profil, parmi celles que le pré-filtre a retenues, sont soumises au modèle. Un refus définitif est enregistré et n'est pas retenté.
